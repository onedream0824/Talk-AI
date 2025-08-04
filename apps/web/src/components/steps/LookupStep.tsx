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

type LoadingStage = 'idle' | 'discovering' | 'extracting' | 'analyzing' | 'processing' | 'complete';
type FallbackMode = 'none' | 'file' | 'text';

export default function LookupStep() {
  const navigate = useNavigate();
  const { nextStep, previousStep, updateUserData, userData } = useOnboardingStore();
  const [domain, setDomain] = useState(userData.domain || '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingStage, setLoadingStage] = useState<LoadingStage>('idle');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ScrapingResult | null>(null);
  const [hasConsented, setHasConsented] = useState(false);
  const [fallbackMode, setFallbackMode] = useState<FallbackMode>('none');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [textContent, setTextContent] = useState('');

  const validateDomain = (domain: string): boolean => {
    // More flexible domain validation regex that supports multiple TLD levels like .com.au
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?(\.[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?)*\.[a-zA-Z]{2,}$/;
    return domainRegex.test(domain.replace(/^https?:\/\//, '').replace(/^www\./, ''));
  };

  const simulateProgressStages = () => {
    setLoadingStage('processing');
    setLoadingProgress(0);
    
    // Simple smooth progress from 0 to 80%
    const progressInterval = setInterval(() => {
      setLoadingProgress(prev => {
        const increment = Math.random() * 1.5 + 0.8; // Increment 0.8-2.3% each time
        return Math.min(prev + increment, 80); // Cap at 80% until API completes
      });
    }, 600); // Update every 600ms for smooth progression
    
    // Cleanup function
    return () => {
      clearInterval(progressInterval);
    };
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
    setLoadingStage('discovering');
    setLoadingProgress(0);
    setResult(null);
    setFallbackMode('none');
    
    // Start progress simulation
    const cleanupProgress = simulateProgressStages();
    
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

      // Complete the progress
      setLoadingStage('complete');
      setLoadingProgress(100);

      // Extract company name from domain (remove TLD)
      const companyName = cleanDomain.split('.')[0].charAt(0).toUpperCase() + cleanDomain.split('.')[0].slice(1);
      
      // Update user data with results
      updateUserData({ 
        domain: cleanDomain,
        companyName: companyName,
        monthlyVisits: data.monthlyVisits || estimateTrafficFromPages(data.pagesScraped),
        contentSource: 'scraping',
        scrapedContent: data.cleanedHtml
      });
      
      setResult(data);
      
    } catch (err) {
      console.error('Scraping error:', err);
      cleanupProgress();
      
      // Ensure we always have a safe error message
      const errorMessage = err instanceof Error 
        ? err.message 
        : typeof err === 'string' 
        ? err 
        : 'Failed to analyze domain. Please try again.';
      
      setError(errorMessage);
      setResult(null);
      setLoadingStage('idle');
      setLoadingProgress(0);
      
      // Show fallback options after error
      setTimeout(() => {
        setFallbackMode('file');
      }, 1000);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type and size - only allow HTML, MD, and TXT
    const allowedTypes = [
      'text/plain', 
      'text/html', 
      'text/markdown'
    ];
    const maxSize = 5 * 1024 * 1024; // 5MB

    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(txt|html|htm|md)$/i)) {
      setError('Only HTML (.html), Markdown (.md), and Text (.txt) files are supported. Please convert your file to one of these formats or copy the text content and use "Enter Text Manually".');
      return;
    }

    if (file.size > maxSize) {
      setError('File size must be less than 5MB');
      return;
    }

    setUploadedFile(file);
    setError('');

    try {
      let fileContent = '';
      
      // Handle different file types properly
      if (file.type === 'text/html' || file.name.match(/\.(html|htm)$/i)) {
        // For HTML files, extract text content by removing HTML tags
        try {
          const htmlContent = await file.text();
          console.log('Raw HTML content preview:', htmlContent.substring(0, 200) + '...');
          
          // Create a temporary DOM element to parse HTML and extract text
          const tempDiv = document.createElement('div');
          tempDiv.innerHTML = htmlContent;
          
          // Remove script and style elements completely
          const scripts = tempDiv.querySelectorAll('script, style, noscript, meta, link');
          scripts.forEach(el => el.remove());
          
          // Also remove comment nodes
          const walker = document.createTreeWalker(
            tempDiv,
            NodeFilter.SHOW_COMMENT,
            null,
            false
          );
          const comments = [];
          let node;
          while (node = walker.nextNode()) {
            comments.push(node);
          }
          comments.forEach(comment => comment.remove());
          
          // Get clean text content
          fileContent = tempDiv.textContent || tempDiv.innerText || '';
          
          // Clean up whitespace and formatting more aggressively
          fileContent = fileContent
            .replace(/\s+/g, ' ')           // Replace multiple whitespace with single space
            .replace(/\n+/g, ' ')           // Replace newlines with spaces
            .replace(/\t+/g, ' ')           // Replace tabs with spaces
            .replace(/\r+/g, ' ')           // Replace carriage returns
            .replace(/\u00A0/g, ' ')        // Replace non-breaking spaces
            .replace(/\u200B/g, '')         // Remove zero-width spaces
            .trim();
            
          console.log('HTML file processing result:', {
            fileName: file.name,
            fileType: file.type,
            originalLength: htmlContent.length,
            extractedLength: fileContent.length,
            preview: fileContent.substring(0, 200) + (fileContent.length > 200 ? '...' : ''),
            firstWords: fileContent.split(' ').slice(0, 10).join(' '),
            wordCount: fileContent.split(' ').filter(word => word.length > 0).length
          });
            
          // Be more lenient with HTML files since they often have less visible text
          if (!fileContent || fileContent.length < 10) {
            setError(`Could not extract enough text content from this HTML file (found ${fileContent.length} characters). The file may be mostly code or have minimal text content. Please copy the visible text content and use the "Enter Text Manually" option.`);
            setUploadedFile(null);
            return;
          }
        } catch (htmlError) {
          console.error('HTML processing error:', htmlError);
          setError('Failed to process HTML file. Please copy the text content and use the "Enter Text Manually" option.');
          setUploadedFile(null);
          return;
        }
      } else if (file.type.startsWith('text/') || file.name.match(/\.(txt|md)$/i)) {
        // Handle text files with proper encoding
        const reader = new FileReader();
        
        const readFile = new Promise<string>((resolve, reject) => {
          reader.onload = (e) => {
            const result = e.target?.result;
            if (typeof result === 'string') {
              resolve(result);
            } else {
              reject(new Error('Failed to read file as text'));
            }
          };
          reader.onerror = () => reject(new Error('Error reading file'));
        });

        // Read as UTF-8 text to prevent garbled content
        reader.readAsText(file, 'UTF-8');
        fileContent = await readFile;
      } else {
        // Fallback for other files
        fileContent = await file.text();
      }

      // Clean up the content
      fileContent = fileContent.trim();
      
      if (!fileContent) {
        setError('The uploaded file appears to be empty. Please try a different file.');
        setUploadedFile(null);
        return;
      }

      if (fileContent.length < 10) {
        setError(`The uploaded file content is too short (${fileContent.length} characters). Please provide a file with more business information.`);
        setUploadedFile(null);
        return;
      }

      await processContentDirectly(fileContent, domain || 'uploaded-content', 'file', file.name);
    } catch (err) {
      console.error('File upload error:', err);
      setError('Failed to process uploaded file. Please ensure it\'s a valid text file and try again.');
      setUploadedFile(null);
    }
  };

  const handleTextSubmit = async () => {
    if (!textContent.trim()) {
      setError('Please enter some content about your business');
      return;
    }

    if (textContent.length < 100) {
      setError('Please provide at least 100 characters of content');
      return;
    }

         try {
       await processContentDirectly(textContent, domain || 'manual-content', 'manual');
     } catch (err) {
       setError('Failed to process the provided content. Please try again.');
     }
  };

  const processContentDirectly = async (content: string, sourceDomain: string, source: 'file' | 'manual', fileName?: string) => {
    setIsAnalyzing(true);
    setLoadingStage('processing');
    setLoadingProgress(0);
    setError('');

    // Simulate smooth progress for file/text processing
    const progressInterval = setInterval(() => {
      setLoadingProgress(prev => {
        const increment = Math.random() * 5 + 2; // Random increment 2-7%
        return Math.min(prev + increment, 90); // Cap at 90% until complete
      });
    }, 200);

    try {
      // Simulate processing time
      await new Promise(resolve => setTimeout(resolve, 3000));

      // Create a result object from the provided content
      const mockResult: ScrapingResult = {
        domain: sourceDomain,
        monthlyVisits: null,
        avgSession: null,
        cleanedHtml: content,
        tokenCount: Math.ceil(content.length / 4), // Rough token estimate
        originalSize: content.length,
        cleanedSize: content.length,
        reductionPercentage: 0,
        pagesScraped: 1,
        cached: false
      };

      const companyName = domain 
        ? domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1)
        : 'Your Business';

      updateUserData({ 
        domain: sourceDomain,
        companyName: companyName,
        monthlyVisits: estimateTrafficFromPages(1),
        contentSource: source,
        fallbackContent: content,
        uploadedFileName: fileName
      });

      clearInterval(progressInterval);
      setLoadingStage('complete');
      setLoadingProgress(100);
      setResult(mockResult);
      setFallbackMode('none');

    } catch (err) {
      clearInterval(progressInterval);
      setError('Failed to process content. Please try again.');
      setLoadingProgress(0);
      setLoadingStage('idle');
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
    setFallbackMode('none');
  };

  const handleProceed = () => {
    if (hasConsented && result) {
      nextStep();
      navigate('/voice');
    }
  };

  const handleBack = () => {
    previousStep();
    navigate('/');
  };

  const handleTryAnother = () => {
    setDomain('');
    setResult(null);
    setError('');
    setHasConsented(false);
    setIsAnalyzing(false);
    setFallbackMode('none');
    setUploadedFile(null);
    setTextContent('');
    setLoadingStage('idle');
    setLoadingProgress(0);
  };

  const getLoadingStageText = (stage: LoadingStage): string => {
    switch (stage) {
      case 'processing': return 'Analyzing your website content and structure...';
      case 'complete': return 'Analysis complete!';
      default: return 'Preparing to analyze...';
    }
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
                    {error && fallbackMode === 'none' && (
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

          {/* Enhanced Loading Progress */}
          {isAnalyzing && (
            <div className="bg-gradient-to-br from-white/90 to-purple-50/90 dark:from-gray-900/90 dark:to-purple-900/30 backdrop-blur-sm rounded-3xl shadow-xl border border-white/20 p-8 max-w-2xl mx-auto">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-2xl mb-4">
                  <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                </div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">
                  Analyzing Your Website
                </h3>
                <p className="text-gray-600 dark:text-gray-300 mb-6">
                  {getLoadingStageText(loadingStage)}
                </p>
              </div>
              
              {/* Progress Bar */}
              <div className="mb-8">
                <div className="flex justify-between text-sm text-gray-600 dark:text-gray-300 mb-2">
                  <span>Progress</span>
                  <span>{Math.round(loadingProgress)}%</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3">
                  <div 
                    className="bg-gradient-to-r from-purple-500 to-indigo-600 h-3 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${loadingProgress}%` }}
                  ></div>
                </div>
              </div>
              


              {/* Time Estimate */}
              <div className="mt-6 text-center">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  This usually takes 30-90 seconds depending on your website size
                </p>
              </div>
            </div>
          )}

          {/* Fallback Options */}
          {fallbackMode !== 'none' && !result && !isAnalyzing && (
            <div className="bg-gradient-to-br from-purple-50/90 to-indigo-50/90 dark:from-purple-900/20 dark:to-indigo-900/20 backdrop-blur-sm rounded-3xl shadow-xl border border-purple-200/50 dark:border-purple-800/50 p-8 mb-8 max-w-2xl mx-auto">
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 bg-purple-100 dark:bg-purple-900/30 rounded-full mb-4">
                  <svg className="w-6 h-6 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-purple-800 dark:text-purple-200 mb-2">
                  Can't Access Your Website?
                </h3>
                <p className="text-purple-700 dark:text-purple-300 mb-6">
                  {error && <span className="block mb-2 text-red-600 dark:text-red-400">{error}</span>}
                  No problem! You can still create your AI voice assistant using one of these alternatives:
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {/* File Upload Option */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-purple-200 dark:border-purple-800/50">
                  <div className="text-center mb-4">
                    <div className="inline-flex items-center justify-center w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-full mb-3">
                      <svg className="w-5 h-5 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                    </div>
                    <h4 className="font-semibold text-gray-900 dark:text-gray-100 mb-2">Upload Content File</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                      Upload a file with your business information (.txt, .html, .md)
                    </p>
                  </div>
                  
                  <label className="block">
                    <input
                      type="file"
                      accept=".txt,.html,.htm,.md,text/plain,text/html,text/markdown"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <div className="w-full px-4 py-3 text-center text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/20 border-2 border-dashed border-purple-300 dark:border-purple-700 rounded-xl hover:bg-purple-100 dark:hover:bg-purple-900/30 cursor-pointer transition-colors">
                      {uploadedFile ? (
                        <span className="text-sm font-medium">{uploadedFile.name}</span>
                      ) : (
                        <span className="text-sm font-medium">Choose File</span>
                      )}
                    </div>
                  </label>
                </div>

                {/* Text Input Option */}
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-purple-200 dark:border-purple-800/50">
                  <div className="text-center mb-4">
                    <div className="inline-flex items-center justify-center w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 rounded-full mb-3">
                      <svg className="w-5 h-5 text-indigo-600 dark:text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </div>
                    <h4 className="font-semibold text-gray-900 dark:text-gray-100 mb-2">Enter Text Manually</h4>
                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                      Paste or type information about your business
                    </p>
                  </div>
                  
                  <div className="space-y-3">
                    <textarea
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Describe your business, services, products, or any other relevant information..."
                      className="w-full px-3 py-2 text-sm bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                      rows={4}
                    />
                    <button
                      onClick={handleTextSubmit}
                      disabled={textContent.length < 100}
                      className="w-full px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl hover:from-purple-700 hover:to-indigo-700 focus:ring-4 focus:ring-purple-500/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Process Text ({textContent.length}/100+ chars)
                    </button>
                  </div>
                </div>
              </div>

              <div className="text-center mt-6">
                <button
                  onClick={() => setFallbackMode('none')}
                  className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 underline"
                >
                  ← Back to domain analysis
                </button>
              </div>
            </div>
          )}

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
                  Your content has been successfully analyzed and processed.
                </p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                  <div className="flex items-center mb-2">
                    <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9v-9m0-9v9" />
                    </svg>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">Source</span>
                  </div>
                  <span className="text-gray-600 dark:text-gray-300">{result.domain}</span>
                </div>
                <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                  <div className="flex items-center mb-2">
                    <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">Content Size</span>
                  </div>
                  <span className="text-gray-600 dark:text-gray-300">{result.tokenCount} tokens</span>
                </div>
                {result.monthlyVisits && (
                  <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                    <div className="flex items-center mb-2">
                      <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                      </svg>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Monthly Traffic</span>
                    </div>
                    <span className="text-gray-600 dark:text-gray-300">
                      {result.monthlyVisits.toLocaleString()} visits
                    </span>
                  </div>
                )}
                {result.avgSession && (
                  <div className="bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6">
                    <div className="flex items-center mb-2">
                      <svg className="w-5 h-5 text-purple-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span className="font-semibold text-gray-900 dark:text-gray-100">Avg Session Duration</span>
                    </div>
                    <span className="text-gray-600 dark:text-gray-300">
                      {formatSessionDuration(result.avgSession)}
                    </span>
                  </div>
                )}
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
                      I confirm this content accurately represents my business and consent to using it for AI voice training. 
                      The analyzed content will be used to create a personalized voice assistant for my business.
                    </span>
                  </div>
                </label>
              </div>

              {/* Back button */}
              <button
                onClick={handleBack}
                className="absolute top-6 left-6 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200/50 dark:border-gray-700/50 rounded-full hover:bg-white dark:hover:bg-gray-800 transition-all duration-200 shadow-sm hover:shadow-md"
              >
                ←
              </button>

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
        </div>
      </div>
    </div>
  );
} 