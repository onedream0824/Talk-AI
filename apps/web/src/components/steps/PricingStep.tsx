import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';

interface PricingPlan {
  id: string;
  name: string;
  price: number;
  period: string;
  conversationLimit: number;
  features: string[];
  recommended: boolean;
  description: string;
}

export default function PricingStep() {

  const navigate = useNavigate();
  const { nextStep, updateUserData, userData } = useOnboardingStore();
  const [selectedPlan, setSelectedPlan] = useState(userData.selectedPlan || '');

  // Simplified competitive pricing with conversation limits
  const pricingPlans: PricingPlan[] = useMemo(() => {
    const monthlyVisits = userData.monthlyVisits || 5000;
    
    // Fixed pricing tiers based on conversation limits and duration caps
    if (monthlyVisits < 10000) {
      // Small sites
      return [
        {
          id: 'starter',
          name: 'Starter',
          price: 3,
          period: '/day',
          conversationLimit: 100,
          features: [
            'Up to 100 conversations/month',
            'Basic voice customization',
            'Email support',
            'Website integration',
            'Usage analytics'
          ],
          recommended: false,
          description: 'Perfect for small websites and blogs'
        },
        {
          id: 'professional',
          name: 'Professional',
          price: 10,
          period: '/day',
          conversationLimit: 500,
          features: [
            'Up to 500 conversations/month',
            'Premium voice models',
            'Priority support',
            'Custom branding',
            'Advanced analytics',
            'API access'
          ],
          recommended: true,
          description: 'Ideal for growing businesses'
        },
        {
          id: 'business',
          name: 'Business',
          price: 16,
          period: '/day',
          conversationLimit: 1000,
          features: [
            'Up to 1,000 conversations/month',
            'Enterprise voice models',
            'Dedicated support',
            'White-label solution',
            'Advanced API access',
            'Custom integrations',
            'Priority processing'
          ],
          recommended: false,
          description: 'Perfect for scaling companies'
        }
      ];
    } else if (monthlyVisits < 100000) {
      // Medium sites
      return [
        {
          id: 'professional',
          name: 'Professional',
          price: 10,
          period: '/day',
          conversationLimit: 500,
          features: [
            'Up to 500 conversations/month',
            'Premium voice models',
            'Priority support',
            'Custom branding',
            'Advanced analytics',
            'API access'
          ],
          recommended: false,
          description: 'For established businesses'
        },
        {
          id: 'business',
          name: 'Business',
          price: 16,
          period: '/day',
          conversationLimit: 1500,
          features: [
            'Up to 1,500 conversations/month',
            'Enterprise voice models',
            'Dedicated support',
            'White-label solution',
            'Advanced API access',
            'Custom integrations',
            'Priority processing'
          ],
          recommended: true,
          description: 'Perfect for scaling companies'
        },
        {
          id: 'enterprise',
          name: 'Enterprise',
          price: 30,
          period: '/day',
          conversationLimit: 3000,
          features: [
            'Up to 3,000 conversations/month',
            'Custom voice training',
            '24/7 dedicated support',
            'Full white-label',
            'Unlimited API access',
            'Custom development',
            'SLA guarantees'
          ],
          recommended: false,
          description: 'For high-volume operations'
        }
      ];
    } else {
      // High traffic sites
      return [
        {
          id: 'business',
          name: 'Business',
          price: 16,
          period: '/day',
          conversationLimit: 1500,
          features: [
            'Up to 1,500 conversations/month',
            'Enterprise voice models',
            'Priority support',
            'Custom branding',
            'Advanced analytics',
            'API access',
            'Priority processing'
          ],
          recommended: false,
          description: 'Perfect for scaling companies'
        },
        {
          id: 'enterprise',
          name: 'Enterprise',
          price: 30,
          period: '/day',
          conversationLimit: 5000,
          features: [
            'Up to 5,000 conversations/month',
            'Custom voice training',
            'Dedicated support team',
            'White-label solution',
            'Unlimited API access',
            'Custom integrations',
            'SLA guarantees'
          ],
          recommended: true,
          description: 'For enterprise-scale operations'
        },
        {
          id: 'enterprise-plus',
          name: 'Enterprise Plus',
          price: 50,
          period: '/day',
          conversationLimit: 10000,
          features: [
            'Up to 10,000 conversations/month',
            'Fully custom voice models',
            '24/7 dedicated support',
            'Complete white-label',
            'Unlimited everything',
            'Custom development team',
            'Premium SLA'
          ],
          recommended: false,
          description: 'For maximum scale and customization'
        }
      ];
    }
  }, [userData.monthlyVisits]);

  const handlePlanSelect = (planId: string) => {
    setSelectedPlan(planId);
    updateUserData({ selectedPlan: planId });
  };

  const handleContinue = () => {
    if (selectedPlan) {
      nextStep();
      navigate('/pay');
    }
  };

  return (
    <div className="pricing-step">
      <div className="pricing-header">
        <h2>Choose Your Plan</h2>
        <p>
          Based on your website traffic ({userData.monthlyVisits?.toLocaleString() || '5,000'} monthly visits),
          here are our recommended pricing tiers:
        </p>
      </div>

      <div className="pricing-grid">
        {pricingPlans.map((plan) => (
          <div
            key={plan.id}
            className={`pricing-card ${selectedPlan === plan.id ? 'selected' : ''} ${
              plan.recommended ? 'recommended' : ''
            }`}
            onClick={() => handlePlanSelect(plan.id)}
          >
            {plan.recommended && (
              <div className="recommended-badge">
                <span>RECOMMENDED FOR YOU</span>
              </div>
            )}
            
            <div className="plan-header">
              <h3>{plan.name}</h3>
              <p className="plan-description">{plan.description}</p>
            </div>

            <div className="plan-pricing">
              <span className="price">${plan.price}</span>
              <span className="period">{plan.period}</span>
            </div>

            <div className="plan-limit">
              {plan.conversationLimit.toLocaleString()} conversations/month
            </div>

            <ul className="plan-features">
              {plan.features.map((feature, index) => (
                <li key={index}>
                  <span className="checkmark">✓</span>
                  {feature}
                </li>
              ))}
            </ul>

            {selectedPlan === plan.id && (
              <div className="selected-indicator">
                <span className="checkmark">✓ Selected</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="pricing-footer">
        <p className="pricing-note">
          All AI costs included • Cancel anytime • No setup fees
        </p>
        
        <button
          onClick={handleContinue}
          disabled={!selectedPlan}
          className="continue-button"
        >
          Continue to Payment
        </button>
      </div>
    </div>
  );
} 