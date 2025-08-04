import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';
import { CheckCircle, Star, ArrowRight, Mail } from 'lucide-react';

interface PricingPlan {
  id: string;
  name: string;
  dailyPrice: number;
  monthlyPrice: number;
  conversationLimit: number;
  features: string[];
  recommended: boolean;
  description: string;
  isEnterprise?: boolean;
}

export default function PricingStep() {
  const navigate = useNavigate();
  const { nextStep, previousStep, updateUserData, userData } = useOnboardingStore();
  const [selectedPlan, setSelectedPlan] = useState(userData.selectedPlan || '');

  // Simplified static pricing tiers based on conversation limits
  const pricingPlans: PricingPlan[] = [
    {
      id: 'starter',
      name: 'Starter',
      dailyPrice: 5,
      monthlyPrice: 150,
      conversationLimit: 100,
      features: [
        '1 voice agent',
        'Up to 100 conversations/month',
        'Basic voice customization',
        'Email support',
        'Website integration',
        'Usage analytics',
        'Standard response time'
      ],
      recommended: false,
      description: 'Perfect for small websites and blogs'
    },
    {
      id: 'professional',
      name: 'Professional',
      dailyPrice: 20,
      monthlyPrice: 600,
      conversationLimit: 500,
      features: [
        'Up to 3 voice agents',
        'Up to 500 conversations/month',
        'Premium voice models',
        'Priority support',
        'Custom branding',
        'Advanced analytics',
        'API access',
        'Faster response time'
      ],
      recommended: true,
      description: 'Ideal for growing businesses'
    },
    {
      id: 'business',
      name: 'Business',
      dailyPrice: 30,
      monthlyPrice: 900,
      conversationLimit: 1000,
      features: [
        'Up to 5 voice agents',
        'Up to 1,000 conversations/month',
        'Enterprise voice models',
        'Dedicated support',
        'Custom integrations',
        'Priority processing',
        'SLA guarantees'
      ],
      recommended: false,
      description: 'Perfect for scaling companies'
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      dailyPrice: -1, // Contact us
      monthlyPrice: -1, // Contact us
      conversationLimit: -1, // Unlimited
      features: [
        'Unlimited voice agents',
        'Unlimited conversations',
        'Custom voice training',
        '24/7 dedicated support',
        'Full white-label solution',
        'Unlimited API access',
        'Custom development',
        'Premium SLA',
        'On-premise deployment',
        'Custom integrations'
      ],
      recommended: false,
      description: 'Custom solutions for enterprise scale',
      isEnterprise: true
    }
  ];

  const handlePlanSelect = (planId: string) => {
    setSelectedPlan(planId);
    updateUserData({ selectedPlan: planId });
  };

  const handleContinue = () => {
    if (!selectedPlan) return;
    
    const plan = pricingPlans.find(p => p.id === selectedPlan);
    if (!plan) return;

    if (plan.isEnterprise) {
      // For enterprise, redirect to contact
      window.location.href = 'mailto:sales@talkai.com?subject=Enterprise%20Plan%20Inquiry&body=Hi,%20I%27m%20interested%20in%20the%20Enterprise%20plan%20for%20my%20domain:%20' + encodeURIComponent(userData.domain || '');
    } else {
      // For regular plans, proceed to payment
      nextStep();
      navigate('/pay');
    }
  };

  const handleBack = () => {
    previousStep();
    navigate('/voice');
  };

  const formatPrice = (dailyPrice: number, monthlyPrice: number) => {
    if (dailyPrice === -1) {
      return 'Contact Us';
    }
    return `$${dailyPrice}/day`;
  };

  const formatConversationLimit = (limit: number) => {
    if (limit === -1) {
      return 'Unlimited';
    }
    return `${limit.toLocaleString()}`;
  };

  // Separate regular plans from enterprise
  const regularPlans = pricingPlans.filter(plan => !plan.isEnterprise);
  const enterprisePlan = pricingPlans.find(plan => plan.isEnterprise);

  const renderPlanCard = (plan: PricingPlan) => (
    <div
      key={plan.id}
      className={`relative bg-gradient-to-br from-white/90 to-purple-50/90 backdrop-blur-sm rounded-xl border-2 transition-all duration-300 hover:shadow-lg cursor-pointer ${
        selectedPlan === plan.id
          ? 'border-purple-500 shadow-lg scale-105 ring-2 ring-purple-200'
          : 'border-gray-200 hover:border-purple-300'
      } ${plan.recommended ? 'ring-2 ring-purple-400 ring-opacity-50' : ''}`}
      onClick={() => handlePlanSelect(plan.id)}
    >
      {/* Recommended Badge */}
      {plan.recommended && (
        <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
          <div className="bg-gradient-to-r from-purple-500 to-indigo-500 text-white px-4 py-1 rounded-full text-sm font-medium flex items-center gap-1">
            <Star className="w-3 h-3" />
            Recommended
          </div>
        </div>
      )}

      <div className="p-6 flex flex-col h-full">
        {/* Plan Header */}
        <div className="text-center mb-6">
          <h3 className="text-xl font-bold text-gray-900 mb-2">{plan.name}</h3>
          <p className="text-sm text-gray-600 mb-4">{plan.description}</p>
          
          {/* Pricing */}
          <div className="mb-4">
            <span className="text-3xl font-bold text-gray-900">
              {formatPrice(plan.dailyPrice, plan.monthlyPrice)}
            </span>
          </div>
          
          {/* Conversation Limit */}
          <div className="text-sm font-medium text-purple-600">
            {formatConversationLimit(plan.conversationLimit)} conversations/month
          </div>
        </div>

        {/* Features */}
        <ul className="space-y-2.5 mb-6 flex-grow">
          {plan.features.map((feature, index) => (
            <li key={index} className="flex items-start gap-2 text-sm text-gray-600">
              <CheckCircle className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        {/* Inline Select Button - Reduced size and consistent alignment */}
        <div className="mt-auto">
          <button
            className={`w-full py-3 px-4 rounded-lg font-medium text-base transition-all duration-300 flex items-center justify-center gap-2 ${
              selectedPlan === plan.id
                ? 'bg-gradient-to-r from-green-500 to-green-600 text-white shadow-md'
                : 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:from-purple-700 hover:to-indigo-700 shadow-md'
            }`}
          >
            {selectedPlan === plan.id ? (
              <>
                <CheckCircle className="w-4 h-4" />
                Selected
              </>
            ) : (
              <>
                Select Plan
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
            Choose Your Plan
          </h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Simple, transparent pricing based on your conversation volume. 
            Start small and scale as you grow.
          </p>
        </div>

        {/* Regular Plans - 3 across */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {regularPlans.map(renderPlanCard)}
        </div>

        {/* Enterprise Plan - Separate Row, Centered */}
        {enterprisePlan && (
          <div className="flex justify-center mb-8">
            <div className="w-full max-w-md">
              {renderPlanCard(enterprisePlan)}
            </div>
          </div>
        )}

        {/* Back button */}
        <button
          onClick={handleBack}
          className="absolute top-6 left-6 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-full hover:bg-white dark:hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow-md"
        >
          ←
        </button>

        {/* Continue Button - Only show when plan is selected */}
        {selectedPlan && (
          <div className="flex justify-center mb-8">
            <button
              onClick={handleContinue}
              className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-8 py-4 rounded-lg font-semibold text-lg hover:from-purple-700 hover:to-indigo-700 transition-all duration-300 flex items-center gap-2 shadow-lg hover:shadow-xl transform hover:scale-105"
            >
              {pricingPlans.find(p => p.id === selectedPlan)?.isEnterprise ? (
                <>
                  <Mail className="w-5 h-5" />
                  Contact Sales
                </>
              ) : (
                <>
                  Continue to Payment
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>
        )}

        {/* Additional Info */}
        <div className="text-center mt-8 text-sm text-gray-500">
          <p>All plans include SSL security, 99.9% uptime SLA, and 30-day money-back guarantee</p>
          <p className="mt-1">Need help choosing? <a href="mailto:support@talkai.com" className="text-purple-600 hover:underline">Contact our team</a></p>
        </div>
      </div>
    </div>
  );
} 