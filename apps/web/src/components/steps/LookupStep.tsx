import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOnboardingStore } from '../../store/onboardingStore';

interface ScrapingResult {
  domain: string;
  monthlyVisits: number | null;
  avgSession: number | null;
  cleanedHtml: string;
  tokenCount: number;
  originalSize: number;
  cleanedSize: number;
  reductionPercentage: number;
  pagesScraped: number;
  cached: boolean;
  error?: string;
}

export default function LookupStep() {
  const navigate = useNavigate();
  const { nextStep, updateUserData, userData } = useOnboardingStore();
  const [domain, setDomain] = useState(userData.domain || '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScrapingResult | null>(null);
  const [hasConsented, setHasConsented] = useState(false);

  const validateDomain = (domain: string): boolean => {
    // More flexible domain validation regex that supports multiple TLD levels like .com.au
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?(\.[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?)*\.[a-zA-Z]{2,}$/;
    return domainRegex.test(domain.replace(/^https?:\/\//, '').replace(/^www\./, ''));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domain.trim()) {
      setError('Please enter a domain name');
      return;
    }

    // Clean and validate domain
    const cleanDomain = domain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
    
    if (!validateDomain(cleanDomain)) {
      setError('Please enter a valid domain name (e.g., example.com)');
      return;
    }

    setError('');
    setIsAnalyzing(true);
    setResult(null);
    
    try {
      // Call the scraping API
      const apiUrl = `/api/scrape?domain=${encodeURIComponent(cleanDomain)}`;
      console.log('Making API request to:', apiUrl);
      const response = await fetch(apiUrl);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error Response:', response.status, errorText);
        throw new Error(`HTTP ${response.status}: ${errorText || 'Failed to analyze domain'}`);
      }

      const data: ScrapingResult = await response.json();
      console.log('API Response:', data);
      
      if (data.error) {
        console.error('Scraping failed:', data.error);
        throw new Error(data.error);
      }

      // Check if we got any content
      if (!data.cleanedHtml || data.cleanedHtml.trim().length === 0) {
        throw new Error('No content could be extracted from this website. The site may be blocking automated access or contain only dynamic content.');
      }

      // Extract company name from domain (remove TLD)
      const companyName = cleanDomain.split('.')[0].charAt(0).toUpperCase() + cleanDomain.split('.')[0].slice(1);
      
      // Update user data with results
      updateUserData({ 
        domain: cleanDomain,
        companyName: companyName,
        monthlyVisits: data.monthlyVisits || estimateTrafficFromPages(data.pagesScraped)
      });
      
      setResult(data);
      
    } catch (err) {
      console.error('Scraping error:', err);
      // Ensure we always have a safe error message
      const errorMessage = err instanceof Error 
        ? err.message 
        : typeof err === 'string' 
        ? err 
        : 'Failed to analyze domain. Please try again.';
      
      setError(errorMessage);
      setResult(null); // Clear any partial results
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Estimate monthly traffic based on number of pages (rough heuristic)
  const estimateTrafficFromPages = (pageCount: number): number => {
    if (pageCount < 5) return 1000;
    if (pageCount < 20) return 5000;
    if (pageCount < 50) return 15000;
    if (pageCount < 100) return 50000;
    return 100000;
  };

  // Format session duration from seconds to human readable format
  const formatSessionDuration = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    
    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
  };

  const handleDomainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDomain(e.target.value);
    setError('');
    setResult(null);
    setHasConsented(false);
  };

  const handleProceed = () => {
    if (hasConsented && result) {
      nextStep();
      navigate('/voice-demo');
    }
  };

  const handleTryAnother = () => {
    setDomain('');
    setResult(null);
    setError('');
    setHasConsented(false);
    setIsAnalyzing(false);
  };

  return (
    <div className="text-center">
      <h2>Analyze Your Website</h2>
      <p className="text-muted" style={{ marginBottom: 'var(--spacing-xl)' }}>
        Enter your domain name and we'll analyze your content to create the perfect AI voice experience.
      </p>

      <form onSubmit={handleSubmit} style={{ maxWidth: '400px', margin: '0 auto' }}>
        <div className="form-group">
          <label htmlFor="domain" className="form-label">
            Website Domain
          </label>
          <input
            type="text"
            id="domain"
            value={domain}
            onChange={handleDomainChange}
            placeholder="example.com"
            className="form-input"
            disabled={isAnalyzing}
            style={{ 
              textAlign: 'center',
              fontSize: 'var(--font-size-lg)',
              padding: 'var(--spacing-lg)'
            }}
          />
          {error && (
            <div style={{ 
              color: 'var(--color-error)', 
              fontSize: 'var(--font-size-sm)',
              marginTop: 'var(--spacing-sm)'
            }}>
              {error}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 'var(--spacing-md)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button 
            type="submit"
            disabled={isAnalyzing || !domain.trim()}
            className="btn btn-primary"
            style={{ 
              fontSize: 'var(--font-size-lg)',
              padding: 'var(--spacing-lg) var(--spacing-2xl)',
              minWidth: '200px'
            }}
          >
            {isAnalyzing ? (
              <>
                <span className="loading" style={{ marginRight: 'var(--spacing-sm)' }}></span>
                Analyzing...
              </>
            ) : (
              result ? 'Analyze Different Domain' : 'Analyze Website'
            )}
          </button>
          
          {result && (
            <button 
              type="button"
              onClick={handleTryAnother}
              className="btn btn-secondary"
              style={{ 
                fontSize: 'var(--font-size-lg)',
                padding: 'var(--spacing-lg) var(--spacing-xl)'
              }}
            >
              Clear & Try Another
            </button>
          )}
        </div>
      </form>

      {/* Results Display */}
      {result && (
        <div style={{ 
          marginTop: 'var(--spacing-2xl)',
          padding: 'var(--spacing-xl)',
          background: 'var(--color-background-alt)',
          borderRadius: 'var(--border-radius-lg)',
          maxWidth: '600px',
          margin: 'var(--spacing-2xl) auto 0'
        }}>
          <h3 style={{ color: 'var(--color-success)', marginBottom: 'var(--spacing-lg)' }}>
            Analysis Complete
          </h3>
          
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(2, 1fr)', 
            gap: 'var(--spacing-lg)',
            textAlign: 'left',
            marginBottom: 'var(--spacing-lg)'
          }}>
            <div>
              <strong>Domain:</strong><br />
              <span className="text-muted">{result.domain}</span>
            </div>
            <div>
              <strong>Pages Analyzed:</strong><br />
              <span className="text-muted">{result.pagesScraped}</span>
            </div>
            <div>
              <strong>Monthly Traffic:</strong><br />
              <span className="text-muted">
                {result.monthlyVisits 
                  ? result.monthlyVisits.toLocaleString() + ' visits' 
                  : 'Data unavailable'}
              </span>
            </div>
            <div>
              <strong>Avg Session Duration:</strong><br />
              <span className="text-muted">
                {result.avgSession 
                  ? formatSessionDuration(result.avgSession) 
                  : 'Data unavailable'}
              </span>
            </div>
          </div>

          {/* Content Preview */}
          <div style={{ 
            marginBottom: 'var(--spacing-lg)',
            textAlign: 'left'
          }}>
            <strong>Content Preview:</strong>
            <div style={{
              marginTop: 'var(--spacing-sm)',
              padding: 'var(--spacing-md)',
              background: 'var(--color-background)',
              borderRadius: 'var(--border-radius)',
              fontSize: 'var(--font-size-sm)',
              color: 'var(--color-text-muted)',
              maxHeight: '120px',
              overflow: 'hidden',
              position: 'relative',
              lineHeight: '1.4'
            }}>
              {result.cleanedHtml ? result.cleanedHtml.substring(0, 300) : 'No content preview available'}
              {result.cleanedHtml && result.cleanedHtml.length > 300 && '...'}
              <div style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: '20px',
                background: 'linear-gradient(transparent, var(--color-background))'
              }} />
            </div>
          </div>

          {/* Consent Section */}
          <div style={{ 
            marginBottom: 'var(--spacing-lg)',
            textAlign: 'left'
          }}>
            <label style={{ 
              display: 'flex',
              alignItems: 'flex-start',
              gap: 'var(--spacing-sm)',
              cursor: 'pointer',
              fontSize: 'var(--font-size-sm)'
            }}>
              <input
                type="checkbox"
                checked={hasConsented}
                onChange={(e) => setHasConsented(e.target.checked)}
                style={{ 
                  marginTop: '2px',
                  accentColor: 'var(--color-primary)'
                }}
              />
              <span>
                I confirm this content accurately represents my website and consent to using it for AI voice training. 
                The analyzed content will be used to create a personalized voice assistant for my business.
              </span>
            </label>
          </div>

          {/* Proceed Button */}
          <button
            onClick={handleProceed}
            disabled={!hasConsented}
            className="btn btn-primary"
            style={{
              fontSize: 'var(--font-size-lg)',
              padding: 'var(--spacing-lg) var(--spacing-2xl)',
              minWidth: '200px',
              opacity: hasConsented ? 1 : 0.6,
              cursor: hasConsented ? 'pointer' : 'not-allowed'
            }}
          >
            Proceed to Voice Selection
          </button>
        </div>
      )}

      {/* Analysis Progress */}
      {isAnalyzing && (
        <div style={{ 
          marginTop: 'var(--spacing-2xl)',
          padding: 'var(--spacing-xl)',
          background: 'var(--color-background-alt)',
          borderRadius: 'var(--border-radius-lg)',
          maxWidth: '400px',
          margin: 'var(--spacing-2xl) auto 0'
        }}>
          <h3>Analyzing Your Website</h3>
          <p className="text-muted" style={{ marginBottom: 'var(--spacing-lg)' }}>
            This may take a moment while we:
          </p>
          <ul style={{ 
            textAlign: 'left', 
            color: 'var(--color-text-muted)',
            fontSize: 'var(--font-size-sm)'
          }}>
            <li>Discover and map your website pages</li>
            <li>Extract and clean your content</li>
            <li>Analyze your site structure</li>
            <li>Prepare content for AI processing</li>
          </ul>
        </div>
      )}
    </div>
  );
} 