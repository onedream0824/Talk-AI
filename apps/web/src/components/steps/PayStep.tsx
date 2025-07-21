import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuth } from '../AuthProvider';
import { CreditCard, Lock, CheckCircle, Loader2, Shield, ArrowLeft } from 'lucide-react';

// API configuration - using Vite proxy for local development
const API_BASE_URL = '/api';

export default function PayStep() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { nextStep, updateUserData, userData, isUserAuthenticated } = useOnboardingStore();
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
  const displayPrice = planDetails?.daily === -1 ? 'Contact Us' : `$${planDetails?.daily}/day`;
  const monthlyPrice = planDetails?.monthly === -1 ? 'Custom' : `~$${planDetails?.monthly}/month`;
  const conversationLimit = planDetails?.conversations === -1 ? 'Unlimited' : `${planDetails?.conversations?.toLocaleString()} conversations/month`;

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const createVoiceAgent = async () => {
    try {
      // Get auth token for API call
      const { supabase } = await import('../../lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.access_token) {
        throw new Error('No valid session token for agent creation');
      }

      const response = await fetch('/api/create-voice-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          domain: userData.domain,
          voicePreference: userData.voicePreference || 'sarah',
          scrapedContent: '',
          plan: userData.selectedPlan,
          userEmail: formData.email,
          userName: formData.name
        })
      });

      if (!response.ok) {
        throw new Error('Failed to create voice agent');
      }

      const result = await response.json();
      
      // Store the agent details in userData
      updateUserData({
        agentId: result.agentId,
        assistantId: result.assistantId,
        widgetCode: result.widgetCode,
        firstMessage: result.firstMessage,
        tempUserId: result.tempUserId
      });

      return result;
    } catch (error) {
      console.error('Error creating voice agent:', error);
      throw error;
    }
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
      alert(`Payment setup failed!\n\nError: ${errorMessage}\n\nPlease:\n1. Check that the API worker is running on localhost:8787\n2. Check the browser console for detailed logs\n3. Verify your internet connection\n\nIf the problem persists, try the "Dev Bypass" button below for testing.`);
    }
  };

  const handleDevBypass = async () => {
    setIsProcessing(true);
    
    try {
      // Create the voice agent even in dev mode
      await createVoiceAgent();
      
      // Update payment status
      updateUserData({ 
        paymentStatus: 'completed'
      });
      
      setIsProcessing(false);
      nextStep();
      navigate('/snippet');
    } catch (error) {
      console.error('Dev bypass failed:', error);
      setIsProcessing(false);
      alert('Dev bypass failed. Check the console for errors.');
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

            {/* Back to pricing button */}
            <button
              onClick={handleBackToPricing}
              className="inline-flex items-center gap-2 text-sm text-purple-600 hover:text-purple-700 mt-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to pricing
            </button>
          </div>

          <div className="grid lg:grid-cols-5 gap-8">
            {/* Payment Form */}
            <div className="lg:col-span-3">
              <div className="bg-gradient-to-br from-white/90 to-purple-50/90 dark:from-gray-900/90 dark:to-purple-900/30 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 p-6">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-3">
                  <CreditCard className="w-6 h-6 text-purple-600" />
                  Checkout Details
                </h2>

                {/* Authentication Status Display */}
                <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-xl p-4 mb-6">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
                    <div>
                      <h4 className="font-semibold text-green-900 dark:text-green-100">Signed in as {user.email}</h4>
                      <p className="text-sm text-green-700 dark:text-green-300">Your agent will be linked to this account</p>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Stripe Notice */}
                  <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                      <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      <div>
                        <h4 className="font-semibold text-blue-900 dark:text-blue-100">Secure Payment by Stripe</h4>
                        <p className="text-sm text-blue-700 dark:text-blue-300">You'll be redirected to Stripe's secure checkout to complete your payment</p>
                      </div>
                    </div>
                  </div>

                  {/* Customer Information */}
                  <div className="space-y-4">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Billing Information</h3>
                    
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="name" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                          Full Name
                        </label>
                        <input
                          id="name"
                          type="text"
                          value={formData.name}
                          onChange={(e) => handleInputChange('name', e.target.value)}
                          className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-all duration-200"
                          placeholder="John Doe"
                          required
                        />
                      </div>

                      <div>
                        <label htmlFor="email" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                          Email Address
                        </label>
                        <input
                          id="email"
                          type="email"
                          value={formData.email}
                          onChange={(e) => handleInputChange('email', e.target.value)}
                          className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-white dark:bg-gray-700 text-gray-900 dark:text-white transition-all duration-200"
                          placeholder="john@example.com"
                          required
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          This should match your account email: {user.email}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={!isFormValid || isProcessing}
                    className={`w-full py-4 px-6 rounded-xl font-semibold text-lg transition-all duration-300 flex items-center justify-center gap-3 ${
                      isFormValid && !isProcessing
                        ? 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-lg hover:shadow-xl transform hover:scale-105'
                        : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    }`}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Redirecting to Stripe...
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-5 h-5" />
                        Continue to Stripe Checkout - {displayPrice}
                      </>
                    )}
                  </button>
                </form>

                {/* Security Notice */}
                <div className="mt-6 flex items-center justify-center gap-2 text-gray-500 dark:text-gray-400 text-sm">
                  <Shield className="w-4 h-4" />
                  Your payment information is secure and encrypted
                </div>
              </div>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-2">
              <div className="bg-gradient-to-br from-white/90 to-purple-50/90 dark:from-gray-900/90 dark:to-purple-900/30 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 p-6 sticky top-8">
                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-6">
                  Order Summary
                </h3>
                
                <div className="space-y-3 mb-5">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 dark:text-gray-300">{planName} Plan</span>
                    <span className="font-semibold text-gray-900 dark:text-white">{displayPrice}</span>
                  </div>
                  
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 dark:text-gray-400">Monthly equivalent</span>
                    <span className="text-gray-500 dark:text-gray-400">{monthlyPrice}</span>
                  </div>
                  
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 dark:text-gray-400">Conversation limit</span>
                    <span className="text-gray-500 dark:text-gray-400">{conversationLimit}</span>
                  </div>

                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 dark:text-gray-400">Domain</span>
                    <span className="text-gray-500 dark:text-gray-400">{userData.domain}</span>
                  </div>

                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 dark:text-gray-400">Voice</span>
                    <span className="text-gray-500 dark:text-gray-400 capitalize">{userData.voicePreference}</span>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 dark:text-gray-300">Setup Fee</span>
                    <span className="font-semibold text-green-600 dark:text-green-400">$0</span>
                  </div>
                  
                  <hr className="border-gray-200 dark:border-gray-700" />
                  
                  <div className="flex justify-between items-center text-lg">
                    <span className="font-bold text-gray-900 dark:text-white">Total</span>
                    <span className="font-bold text-purple-600 dark:text-purple-400">{displayPrice}</span>
                  </div>
                </div>

                {/* Features Reminder */}
                <div className="space-y-2 mb-5">
                  <h4 className="font-semibold text-gray-900 dark:text-white text-sm">What's included:</h4>
                  <div className="space-y-2">
                    {[
                      'AI voice assistant for your website',
                      'Custom voice and personality',
                      'Real-time visitor engagement',
                      'Analytics and insights',
                      'Easy website integration'
                    ].map((feature, index) => (
                      <div key={index} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                        <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                        {feature}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Trust Indicators */}
                <div className="space-y-2 text-xs text-gray-500 dark:text-gray-400">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    30-day money-back guarantee
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    Cancel anytime
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
                    No hidden fees
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Developer Bypass Button */}
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={handleDevBypass}
              disabled={isProcessing}
              className="bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-bold py-3 px-8 rounded-xl transition-all duration-300 transform hover:scale-105 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isProcessing ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Agent...
                </span>
              ) : (
                '🚀 SKIP PAYMENT (DEV MODE)'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
} 
