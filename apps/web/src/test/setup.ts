import '@testing-library/jest-dom';

// Mock global __VAPI_OFFLINE__ flag
Object.defineProperty(globalThis, '__VAPI_OFFLINE__', {
  value: false,
  writable: true,
  configurable: true
}); 