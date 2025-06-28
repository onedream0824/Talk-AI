import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AgentDemoPanel } from '../AgentDemoPanel';

// Mock the global __VAPI_OFFLINE__ flag
Object.defineProperty(globalThis, '__VAPI_OFFLINE__', {
  value: false,
  writable: true,
  configurable: true
});

// Mock dynamic import for @vapi-ai/web
vi.mock('@vapi-ai/web', () => ({
  default: vi.fn().mockImplementation(() => ({
    start: vi.fn(),
    stop: vi.fn(),
    isMuted: vi.fn(() => false),
    setMuted: vi.fn()
  }))
}));

describe('AgentDemoPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset offline flag
    (globalThis as any).__VAPI_OFFLINE__ = false;
  });

  it('renders without crashing', () => {
    render(<AgentDemoPanel />);
    expect(screen.getByText('Voice Assistant Demo')).toBeInTheDocument();
  });

  it('shows offline mode indicator when __VAPI_OFFLINE__ is true', () => {
    // Set offline mode
    (globalThis as any).__VAPI_OFFLINE__ = true;
    
    render(<AgentDemoPanel />);
    
    expect(screen.getByText('Offline Mode')).toBeInTheDocument();
    expect(screen.getByText(/Using mock VAPI client/)).toBeInTheDocument();
  });

  it('does not show offline mode indicator when __VAPI_OFFLINE__ is false', () => {
    render(<AgentDemoPanel />);
    
    expect(screen.queryByText('Offline Mode')).not.toBeInTheDocument();
  });

  it('loads VAPI SDK and enables start button when not in offline mode', async () => {
    render(<AgentDemoPanel />);
    
    // Click load SDK button (using partial text match for emoji button)
    const loadButton = screen.getByText(/Load Voice SDK/);
    fireEvent.click(loadButton);
    
    // Wait for SDK to load
    await waitFor(() => {
      expect(screen.getByText(/Start Call/)).toBeInTheDocument();
    });
  });

  it('loads mock client in offline mode', async () => {
    // Set offline mode
    (globalThis as any).__VAPI_OFFLINE__ = true;
    
    render(<AgentDemoPanel />);
    
    // Click load SDK button to load mock client
    const loadButton = screen.getByText(/Load Voice SDK/);
    fireEvent.click(loadButton);
    
    // Wait for mock client to load
    await waitFor(() => {
      expect(screen.getByText(/Start Call/)).toBeInTheDocument();
    });
  });

  it('simulates voice call in offline mode', async () => {
    // Set offline mode
    (globalThis as any).__VAPI_OFFLINE__ = true;
    
    // Spy on console.log to verify mock behavior
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    
    render(<AgentDemoPanel />);
    
    // First load the mock client
    const loadButton = screen.getByText(/Load Voice SDK/);
    fireEvent.click(loadButton);
    
    // Wait for mock client to load
    await waitFor(() => {
      expect(screen.getByText(/Start Call/)).toBeInTheDocument();
    });
    
    // Start a call
    const startButton = screen.getByText(/Start Call/);
    fireEvent.click(startButton);
    
    // Should show call active state
    expect(screen.getByText(/Call Active/)).toBeInTheDocument();
    
    // Verify console logs
    expect(consoleSpy).toHaveBeenCalledWith('🔧 VAPI_OFFLINE mode - using mock client');
    expect(consoleSpy).toHaveBeenCalledWith('Mock VAPI start:', expect.any(Object));
    
    // Stop the call
    const stopButton = screen.getByText(/Stop Call/);
    fireEvent.click(stopButton);
    
    expect(consoleSpy).toHaveBeenCalledWith('Mock VAPI stop');
    expect(screen.getByText(/Start Call/)).toBeInTheDocument();
    
    consoleSpy.mockRestore();
  });

  it('handles errors gracefully', async () => {
    // Mock import to throw an error
    vi.doMock('@vapi-ai/web', () => {
      throw new Error('Failed to load SDK');
    });
    
    render(<AgentDemoPanel />);
    
    const loadButton = screen.getByText(/Load Voice SDK/);
    fireEvent.click(loadButton);
    
    await waitFor(() => {
      expect(screen.getByText(/Failed to load voice SDK/)).toBeInTheDocument();
    });
  });
});
 