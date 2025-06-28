/// <reference types="vite/client" />

declare global {
  const __VAPI_OFFLINE__: boolean;
  
  interface Window {
    __VAPI_OFFLINE__?: boolean;
  }
}

export {};
