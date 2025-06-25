import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';

const pricingPlans = [
  {
    id: 'starter',
    name: 'Starter',
    price: 29,
    period: 'month',
    features: [
      'Up to 1,000 conversations/month',
      'Basic voice customization',
      'Email support',
      'Website integration'
    ],
    recommended: false
  },
  {
    id: 'professional',
    name: 'Professional',
    price: 79,
    period: 'month',
    features: [
      'Up to 10,000 conversations/month',
      'Advanced voice customization',
      'Priority support',
      'Analytics dashboard',
      'Custom branding'
    ],
    recommended: true
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 199,
    period: 'month',
    features: [
      'Unlimited conversations',
      'Multiple voice personalities',
      'Dedicated support',
      'Advanced analytics',
      'White-label solution',
      'API access'
    ],
    recommended: false
  }
];

export default function PricingStep() {
  const navigate = useNavigate();
  const { nextStep, updateUserData, userData } = useOnboardingStore();
  const [selectedPlan, setSelectedPlan] = useState(userData.selectedPlan || '');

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
    <div className="text-center">
      <h2>Choose Your Plan</h2>
      <p className="text-muted" style={{ marginBottom: 'var(--spacing-xl)' }}>
        Select the plan that best fits your needs. You can upgrade or downgrade anytime.
      </p>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', 
        gap: 'var(--spacing-lg)', 
        marginBottom: 'var(--spacing-xl)' 
      }}>
        {pricingPlans.map((plan) => (
          <div
            key={plan.id}
            className={`card ${selectedPlan === plan.id ? 'selected' : ''}`}
            onClick={() => handlePlanSelect(plan.id)}
            style={{ 
              cursor: 'pointer',
              position: 'relative',
              border: plan.recommended ? '2px solid var(--color-primary)' : undefined
            }}
          >
            {plan.recommended && (
              <div style={{
                position: 'absolute',
                top: '-10px',
                left: '50%',
                transform: 'translateX(-50%)',
                backgroundColor: 'var(--color-primary)',
                color: 'white',
                padding: 'var(--spacing-xs) var(--spacing-md)',
                borderRadius: 'var(--border-radius-md)',
                fontSize: 'var(--font-size-sm)',
                fontWeight: 600
              }}>
                RECOMMENDED
              </div>
            )}
            
            <div style={{ textAlign: 'center', marginBottom: 'var(--spacing-lg)' }}>
              <h3 style={{ margin: '0 0 var(--spacing-sm) 0', fontSize: 'var(--font-size-xl)' }}>
                {plan.name}
              </h3>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 'var(--spacing-xs)' }}>
                <span style={{ fontSize: 'var(--font-size-3xl)', fontWeight: 700, color: 'var(--color-primary)' }}>
                  ${plan.price}
                </span>
                <span style={{ color: 'var(--color-text-muted)' }}>
                  /{plan.period}
                </span>
              </div>
            </div>
            
            <ul style={{ 
              listStyle: 'none', 
              padding: 0, 
              margin: 0,
              textAlign: 'left'
            }}>
              {plan.features.map((feature, index) => (
                <li key={index} style={{ 
                  padding: 'var(--spacing-sm) 0',
                  position: 'relative',
                  paddingLeft: 'var(--spacing-lg)'
                }}>
                  <span style={{
                    position: 'absolute',
                    left: 0,
                    color: 'var(--color-success)',
                    fontWeight: 600
                  }}>
                    ✓
                  </span>
                  {feature}
                </li>
              ))}
            </ul>
            
            {selectedPlan === plan.id && (
              <div style={{
                marginTop: 'var(--spacing-lg)',
                color: 'var(--color-success)',
                fontWeight: 600,
                textAlign: 'center'
              }}>
                ✓ Selected
              </div>
            )}
          </div>
        ))}
      </div>
      
      <button
        onClick={handleContinue}
        disabled={!selectedPlan}
        className="btn btn-primary"
        style={{ fontSize: 'var(--font-size-lg)', padding: 'var(--spacing-lg) var(--spacing-2xl)' }}
      >
        Continue with {selectedPlan ? pricingPlans.find(p => p.id === selectedPlan)?.name : 'Selected Plan'}
      </button>
    </div>
  );
} 