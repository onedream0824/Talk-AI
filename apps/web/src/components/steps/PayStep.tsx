import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';

export default function PayStep() {
  const navigate = useNavigate();
  const { nextStep, updateUserData, userData } = useOnboardingStore();
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [isProcessing, setIsProcessing] = useState(false);
  const [formData, setFormData] = useState({
    cardNumber: '',
    expiryDate: '',
    cvv: '',
    name: '',
    email: ''
  });

  // Get selected plan details
  const planPrices = { starter: 29, professional: 79, enterprise: 199 };
  const planNames = { starter: 'Starter', professional: 'Professional', enterprise: 'Enterprise' };
  const selectedPlan = userData.selectedPlan as keyof typeof planPrices;
  const planPrice = planPrices[selectedPlan] || 0;
  const planName = planNames[selectedPlan] || 'Unknown Plan';

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    // Simulate payment processing
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Update payment status
    updateUserData({ paymentStatus: 'completed' });
    
    setIsProcessing(false);
    nextStep();
    navigate('/snippet');
  };

  const handleDevBypass = () => {
    // Developer bypass for testing
    updateUserData({ paymentStatus: 'completed' });
    nextStep();
    navigate('/snippet');
  };

  const isFormValid = formData.cardNumber.length >= 16 && 
                     formData.expiryDate.length >= 5 && 
                     formData.cvv.length >= 3 && 
                     formData.name.trim() && 
                     formData.email.trim();

  return (
    <div style={{ maxWidth: '500px', margin: '0 auto' }}>
      <h2 className="text-center">Complete Your Payment</h2>
      <p className="text-muted text-center" style={{ marginBottom: 'var(--spacing-xl)' }}>
        You're almost done! Complete your payment to start using TalkAI.
      </p>

      {/* Order Summary */}
      <div style={{
        backgroundColor: 'var(--color-background-alt)',
        padding: 'var(--spacing-lg)',
        borderRadius: 'var(--border-radius-lg)',
        marginBottom: 'var(--spacing-xl)'
      }}>
        <h3 style={{ margin: '0 0 var(--spacing-md) 0' }}>Order Summary</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--spacing-sm)' }}>
          <span>{planName} Plan</span>
          <span>${planPrice}/month</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--spacing-sm)' }}>
          <span>Setup Fee</span>
          <span>$0</span>
        </div>
        <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', margin: 'var(--spacing-md) 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 'var(--font-size-lg)' }}>
          <span>Total</span>
          <span>${planPrice}/month</span>
        </div>
      </div>

      {/* Payment Form */}
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label">Payment Method</label>
          <div style={{ display: 'flex', gap: 'var(--spacing-md)', marginBottom: 'var(--spacing-md)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer' }}>
              <input
                type="radio"
                value="card"
                checked={paymentMethod === 'card'}
                onChange={(e) => setPaymentMethod(e.target.value)}
              />
              💳 Credit Card
            </label>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="name" className="form-label">Full Name</label>
          <input
            id="name"
            type="text"
            value={formData.name}
            onChange={(e) => handleInputChange('name', e.target.value)}
            className="form-input"
            placeholder="John Doe"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="email" className="form-label">Email Address</label>
          <input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => handleInputChange('email', e.target.value)}
            className="form-input"
            placeholder="john@example.com"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="cardNumber" className="form-label">Card Number</label>
          <input
            id="cardNumber"
            type="text"
            value={formData.cardNumber}
            onChange={(e) => handleInputChange('cardNumber', e.target.value.replace(/\D/g, '').slice(0, 16))}
            className="form-input"
            placeholder="1234 5678 9012 3456"
            required
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-md)' }}>
          <div className="form-group">
            <label htmlFor="expiryDate" className="form-label">Expiry Date</label>
            <input
              id="expiryDate"
              type="text"
              value={formData.expiryDate}
              onChange={(e) => {
                let value = e.target.value.replace(/\D/g, '');
                if (value.length >= 2) {
                  value = value.slice(0, 2) + '/' + value.slice(2, 4);
                }
                handleInputChange('expiryDate', value);
              }}
              className="form-input"
              placeholder="MM/YY"
              maxLength={5}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="cvv" className="form-label">CVV</label>
            <input
              id="cvv"
              type="text"
              value={formData.cvv}
              onChange={(e) => handleInputChange('cvv', e.target.value.replace(/\D/g, '').slice(0, 3))}
              className="form-input"
              placeholder="123"
              maxLength={3}
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!isFormValid || isProcessing}
          className="btn btn-primary"
          style={{ width: '100%', fontSize: 'var(--font-size-lg)', marginTop: 'var(--spacing-lg)' }}
        >
          {isProcessing ? 'Processing Payment...' : `Pay $${planPrice}/month`}
        </button>
      </form>

      <p style={{ 
        textAlign: 'center', 
        fontSize: 'var(--font-size-sm)', 
        color: 'var(--color-text-muted)', 
        marginTop: 'var(--spacing-lg)' 
      }}>
        🔒 Your payment information is secure and encrypted
      </p>

      {/* Developer bypass button */}
      <button
        type="button"
        onClick={handleDevBypass}
        style={{
          width: '100%',
          marginTop: 'var(--spacing-lg)',
          padding: 'var(--spacing-md)',
          backgroundColor: '#ff6b35',
          color: 'white',
          border: 'none',
          borderRadius: 'var(--border-radius)',
          cursor: 'pointer',
          fontSize: '18px',
          fontWeight: 'bold'
        }}
      >
        🚀 SKIP PAYMENT (DEV MODE)
      </button>
    </div>
  );
} 