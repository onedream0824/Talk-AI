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
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-indigo-50 dark:from-purple-950/20 dark:via-gray-950 dark:to-indigo-950/20">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-2xl mb-6">
              <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 bg-clip-text text-transparent mb-4">
              Analyze Your Website
            </h1>
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Enter your domain name and we'll analyze your content to create the perfect AI voice experience.
            </p>
          </div>

          {/* Form Card */}
                      <div className="bg-gradient-to-br from-white/90 to-purple-50/90 dark:from-gray-900/90 dark:to-purple-900/30 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 p-8 mb-8 max-w-2xl mx-auto">
            <form onSubmit={handleSubmit}>
              <div className="space-y-6">
                <div>
                  <label htmlFor="domain" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                    Website Domain
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      id="domain"
                      value={domain}
                      onChange={handleDomainChange}
                      placeholder="example.com"
                      disabled={isAnalyzing}
                      className="w-full px-6 py-4 text-center text-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                    {error && (
                      <div className="absolute -bottom-6 left-0 right-0 text-sm text-red-600 dark:text-red-400 text-center">
                        {error}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-4 justify-center flex-wrap pt-4">
                  <button 
                    type="submit"
                    disabled={isAnalyzing || !domain.trim()}
                    className="px-8 py-4 text-lg font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-2xl hover:from-purple-700 hover:to-indigo-700 focus:ring-4 focus:ring-purple-500/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transform hover:scale-[1.02] active:scale-[0.98] min-w-[200px]"
                  >
                    {isAnalyzing ? (
                      <div className="flex items-center justify-center">
                        <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin mr-3"></div>
                        Analyzing...
                      </div>
                    ) : (
                      result ? 'Analyze Different Domain' : 'Analyze Website'
                    )}
                  </button>
                  
                  {result && (
                    <button 
                      type="button"
                      onClick={handleTryAnother}
                      className="px-6 py-4 text-lg font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-700 focus:ring-4 focus:ring-gray-500/25 transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98]"
                    >
                      Clear & Try Another
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>

          {/* Results Display */}
          {result && (
            <div className="bg-gradient-to-br from-white/90 to-purple-50/90 dark:from-gray-900/90 dark:to-purple-900/30 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 p-8 mb-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-12 h-12 bg-green-100 dark:bg-green-900/30 rounded-full mb-4">
                  <svg className="w-6 h-6 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-green-600 dark:text-green-400 mb-2">
                  Analysis Complete!
                </h3>
                <p className="text-gray-600 dark:text-gray-300">
                  Your website content has been successfully analyzed and processed.
                </p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                  <div className="flex items-center mb-2">
                    <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9v-9m0-9v9" />
                    </svg>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">Domain</span>
                  </div>
                  <span className="text-gray-600 dark:text-gray-300">{result.domain}</span>
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                  <div className="flex items-center mb-2">
                    <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">Pages Analyzed</span>
                  </div>
                  <span className="text-gray-600 dark:text-gray-300">{result.pagesScraped}</span>
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                  <div className="flex items-center mb-2">
                    <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">Monthly Traffic</span>
                  </div>
                  <span className="text-gray-600 dark:text-gray-300">
                    {result.monthlyVisits 
                      ? result.monthlyVisits.toLocaleString() + ' visits' 
                      : 'Data unavailable'}
                  </span>
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                  <div className="flex items-center mb-2">
                    <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">Avg Session Duration</span>
                  </div>
                  <span className="text-gray-600 dark:text-gray-300">
                    {result.avgSession 
                      ? formatSessionDuration(result.avgSession) 
                      : 'Data unavailable'}
                  </span>
                </div>
              </div>

              {/* Content Preview */}
              <div className="mb-8">
                <div className="flex items-center mb-4">
                  <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">Content Preview</span>
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6 relative">
                  <div className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-h-32 overflow-hidden">
                    {result.cleanedHtml ? result.cleanedHtml.substring(0, 300) : 'No content preview available'}
                    {result.cleanedHtml && result.cleanedHtml.length > 300 && '...'}
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-gray-50 dark:from-gray-800/50 to-transparent rounded-b-2xl pointer-events-none" />
                </div>
              </div>

              {/* Consent Section */}
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-2xl p-6 mb-8">
                <label className="flex items-start cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasConsented}
                    onChange={(e) => setHasConsented(e.target.checked)}
                    className="mt-1 mr-4 w-5 h-5 text-purple-600 bg-gray-100 border-gray-300 rounded focus:ring-purple-500 focus:ring-2 dark:focus:ring-purple-600 dark:ring-offset-gray-800 dark:bg-gray-700 dark:border-gray-600"
                  />
                  <div>
                    <span className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
                      I confirm this content accurately represents my website and consent to using it for AI voice training. 
                      The analyzed content will be used to create a personalized voice assistant for my business.
                    </span>
                  </div>
                </label>
              </div>

              {/* Proceed Button */}
              <div className="text-center">
                <button
                  onClick={handleProceed}
                  disabled={!hasConsented}
                  className="px-8 py-4 text-lg font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-2xl hover:from-purple-700 hover:to-indigo-700 focus:ring-4 focus:ring-purple-500/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transform hover:scale-[1.02] active:scale-[0.98] min-w-[250px]"
                >
                  Proceed to Voice Selection →
                </button>
              </div>
            </div>
          )}

          {/* Analysis Progress */}
          {isAnalyzing && (
            <div className="bg-gradient-to-br from-white/90 to-purple-50/90 dark:from-gray-900/90 dark:to-purple-900/30 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 p-8 max-w-2xl mx-auto">
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-2xl mb-4">
                  <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                </div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
                  Analyzing Your Website
                </h3>
                <p className="text-gray-600 dark:text-gray-300 mb-6">
                  This may take a moment while we process your content...
                </p>
              </div>
              
              <div className="space-y-4">
                <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
                  <div className="w-2 h-2 bg-purple-500 rounded-full mr-3 animate-pulse"></div>
                  Discover and map your website pages
                </div>
                <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
                  <div className="w-2 h-2 bg-purple-500 rounded-full mr-3 animate-pulse" style={{ animationDelay: '0.2s' }}></div>
                  Extract and clean your content
                </div>
                <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
                  <div className="w-2 h-2 bg-purple-500 rounded-full mr-3 animate-pulse" style={{ animationDelay: '0.4s' }}></div>
                  Analyze your site structure
                </div>
                <div className="flex items-center text-sm text-gray-600 dark:text-gray-300">
                  <div className="w-2 h-2 bg-purple-500 rounded-full mr-3 animate-pulse" style={{ animationDelay: '0.6s' }}></div>
                  Prepare content for AI processing
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
} 