import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuth } from '../AuthProvider';
import { CreditCard, Lock, CheckCircle, Loader2, Shield } from 'lucide-react';

// API configuration - using Vite proxy for local development
const API_BASE_URL = '/api';

export default function PayStep() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { updateUserData, userData, isUserAuthenticated } = useOnboardingStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const [formData, setFormData] = useState({
    name: userData.customerName || user?.user_metadata?.full_name || '',
    email: userData.customerEmail || user?.email || ''
  });

  // Get selected plan details - Updated pricing structure
  const planPrices = { 
    starter: { daily: 5, monthly: 150, conversations: 100 }, 
    professional: { daily: 20, monthly: 600, conversations: 500 }, 
    business: { daily: 30, monthly: 900, conversations: 1000 },
    enterprise: { daily: -1, monthly: -1, conversations: -1 } // Contact us
  };
  const planNames = { 
    starter: 'Starter', 
    professional: 'Professional', 
    business: 'Business',
    enterprise: 'Enterprise' 
  };
  
  const selectedPlan = userData.selectedPlan as keyof typeof planPrices;
  const planDetails = planPrices[selectedPlan];
  const planName = planNames[selectedPlan] || 'Unknown Plan';
  
  // Validation and edge case handling
  useEffect(() => {
    // Check authentication first
    if (!isUserAuthenticated() || !user) {
      console.log('User not authenticated, redirecting to home');
      navigate('/');
      return;
    }

    // Check required onboarding data
    if (!userData.domain || !userData.voicePreference || !userData.selectedPlan) {
      console.log('Missing required onboarding data, redirecting to lookup');
      navigate('/lookup');
      return;
    }

    // If no plan is selected, redirect back to pricing
    if (!userData.selectedPlan) {
      console.log('No plan selected, redirecting to pricing');
      navigate('/pricing');
      return;
    }

    // If enterprise plan somehow reached payment page, redirect to pricing
    if (userData.selectedPlan === 'enterprise') {
      console.log('Enterprise plan detected, redirecting to pricing');
      navigate('/pricing');
      return;
    }

    // If plan doesn't exist in our system, redirect to pricing
    if (!planDetails) {
      console.log('Invalid plan detected, redirecting to pricing');
      navigate('/pricing');
      return;
    }
  }, [userData.selectedPlan, planDetails, navigate, isUserAuthenticated, user, userData.domain, userData.voicePreference]);

  // Don't render if we don't have a valid authenticated user and plan
  if (!isUserAuthenticated() || !user || !userData.selectedPlan || userData.selectedPlan === 'enterprise' || !planDetails) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600 mx-auto mb-4" />
          <p className="text-gray-600">Validating authentication and plan...</p>
        </div>
      </div>
    );
  }
  
  // For display purposes, use daily price
  const displayPrice = planDetails?.daily === -1 ? 'Contact Us' : `$${planDetails?.daily}`;

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    try {
      // Validate authentication before proceeding
      if (!isUserAuthenticated() || !user) {
        throw new Error('You must be signed in to complete payment');
      }

      // Validate form data
      if (!formData.name.trim() || !formData.email.trim()) {
        throw new Error('Please fill in all required fields');
      }

      // Save customer data to store before redirecting
      updateUserData({
        customerName: formData.name,
        customerEmail: formData.email
      });

      console.log('=== STARTING STRIPE CHECKOUT PROCESS ===');
      console.log('Authenticated User ID:', user.id);
      console.log('Authenticated User Email:', user.email);
      console.log('Selected plan:', userData.selectedPlan);
      console.log('Domain:', userData.domain);
      console.log('Customer data:', { name: formData.name, email: formData.email });
      console.log('API Base URL:', API_BASE_URL);
      
      // Step 1: Get pricing JWT from our pricing API
      console.log('Step 1: Calling pricing API...');
      const pricingResponse = await fetch(`${API_BASE_URL}/price`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          selectedPlan: userData.selectedPlan,
          domain: userData.domain || 'example.com'
        })
      });

      console.log('Pricing response status:', pricingResponse.status);

      if (!pricingResponse.ok) {
        const errorText = await pricingResponse.text();
        console.error('Pricing API error response:', errorText);
        throw new Error(`Pricing API failed (${pricingResponse.status}): ${errorText}`);
      }

      const pricingData = await pricingResponse.json();
      console.log('Pricing API success! Data:', pricingData);

      if (!pricingData.priceJWT) {
        throw new Error('No price JWT received from pricing API');
      }

      // Step 2: Create Stripe checkout session with authenticated user metadata
      console.log('Step 2: Calling Stripe checkout API with authenticated user metadata...');
      const checkoutPayload = {
        priceToken: pricingData.priceJWT,          // ✅ Required for Stripe
        customerEmail: formData.email,             // ✅ Required for Stripe  
        customerName: formData.name,               // ✅ Required for Stripe
        successUrl: `${window.location.origin}/snippet?session_id={CHECKOUT_SESSION_ID}`, // ✅ Required
        cancelUrl: `${window.location.origin}/pay`, // ✅ Required
        metadata: {                                // ✅ User data properly in metadata
          userId: user.id,
          domain: userData.domain,
          tier: userData.selectedPlan,
          voicePreset: userData.voicePreference,
          userEmail: user.email
        }
      };
      console.log('Checkout payload:', checkoutPayload);

      const checkoutResponse = await fetch(`${API_BASE_URL}/stripe/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(checkoutPayload)
      });

      console.log('Checkout response status:', checkoutResponse.status);

      if (!checkoutResponse.ok) {
        const errorText = await checkoutResponse.text();
        console.error('Stripe checkout API error response:', errorText);
        
        // Try to parse as JSON for better error details
        let errorDetails = errorText;
        try {
          const errorJson = JSON.parse(errorText);
          errorDetails = errorJson.message || errorJson.error || errorText;
        } catch (e) {
          // Keep original text if not valid JSON
        }
        
        throw new Error(`Stripe checkout failed (${checkoutResponse.status}): ${errorDetails}`);
      }

      const checkoutData = await checkoutResponse.json();
      console.log('Stripe checkout API success! Data:', checkoutData);

      // Step 3: Redirect to Stripe Checkout
      if (checkoutData.sessionUrl || checkoutData.url) {
        const redirectUrl = checkoutData.sessionUrl || checkoutData.url;
        console.log('Step 3: Redirecting to Stripe checkout:', redirectUrl);
        
        // Store user data before redirect
        updateUserData({ 
          paymentStatus: 'pending',
          customerEmail: formData.email,
          customerName: formData.name
        });
        
        window.location.href = redirectUrl;
      } else {
        console.error('No checkout URL in response:', checkoutData);
        throw new Error('No checkout URL received from Stripe API');
      }

    } catch (error) {
      console.error('=== PAYMENT PROCESS FAILED ===');
      console.error('Error details:', error);
      console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      
      setIsProcessing(false);
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      // More detailed error message for users
      alert(`Payment setup failed!\n\nError: ${errorMessage}\n\nPlease:\n1. Check that the API worker is running on localhost:8787\n2. Check the browser console for detailed logs\n3. Verify your internet connection\n\nPlease try again or contact support if the issue persists.`);
    }
  };



  const handleBackToPricing = () => {
    navigate('/pricing');
  };

  const isFormValid = formData.name.trim() && formData.email.trim();

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 dark:from-gray-900 dark:via-gray-800 dark:to-purple-900/20">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-4 py-2 rounded-full text-sm font-medium mb-6">
              <CheckCircle className="w-4 h-4" />
              Final Step
            </div>
            
            <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-purple-600 via-purple-700 to-indigo-600 bg-clip-text text-transparent mb-4">
              Complete Your Order
            </h1>
            
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-xl mx-auto">
              You're almost done! Enter your details and we'll redirect you to Stripe's secure checkout.
            </p>

            {/* Back button */}
            <button
              onClick={handleBackToPricing}
              className="absolute top-6 left-6 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-full hover:bg-white dark:hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow-md"
            >
              ←
            </button>
          </div>

          <div className="max-w-2xl mx-auto space-y-6">
            {/* Order Summary */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 bg-purple-600 rounded-full"></div>
                  <div>
                    <div className="text-sm font-semibold text-gray-900 dark:text-white">{planName} Plan</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 font-medium">{userData.domain}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-bold text-gray-900 dark:text-white">{displayPrice}</div>
                  <div className="text-xs text-purple-600 dark:text-purple-400 font-medium">per day</div>
                </div>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                <div className="w-3 h-3 text-green-600 dark:text-green-400">
                  <svg fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  30-day money-back guarantee • Cancel anytime
                </div>
              </div>
            </div>

            {/* Payment Form */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6 flex items-center justify-center gap-3">
                <CreditCard className="w-6 h-6 text-purple-600" />
                Complete Your Order
              </h2>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-4">
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Full Name
                    </label>
                    <input
                      id="name"
                      type="text"
                      value={formData.name}
                      onChange={(e) => handleInputChange('name', e.target.value)}
                      className="w-full px-4 py-3 border-2 border-gray-300 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-all duration-200"
                      placeholder="Enter your full name"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Email Address
                    </label>
                    <input
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleInputChange('email', e.target.value)}
                      className="w-full px-4 py-3 border-2 border-gray-300 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-all duration-200"
                      placeholder="Enter your email address"
                      required
                    />
                  </div>
                </div>

                {/* Submit Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={!isFormValid || isProcessing}
                    className={`w-full py-4 px-6 rounded-xl font-bold text-lg transition-all duration-300 flex items-center justify-center gap-3 ${
                      isFormValid && !isProcessing
                        ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-lg hover:shadow-xl transform hover:scale-[1.02]'
                        : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Lock className="w-5 h-5" />
                        Complete Payment • {displayPrice}
                      </>
                    )}
                  </button>
                  
                  <div className="mt-3 flex items-center justify-center gap-2 text-gray-500 dark:text-gray-400 text-sm">
                    <Shield className="w-4 h-4" />
                    Secured by Stripe
                  </div>
                </div>
              </form>
            </div>
          </div>


        </div>
      </div>
    </div>
  );
} 

