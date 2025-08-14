import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

interface AdminContextType {
  isAuthenticated: boolean;
  login: (key: string) => Promise<boolean>;
  logout: () => void;
  adminKey: string | null;
  supabaseAdmin: SupabaseClient | null;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export function AdminProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminKey, setAdminKey] = useState<string | null>(null);
  const [supabaseAdmin, setSupabaseAdmin] = useState<SupabaseClient | null>(null);

  useEffect(() => {
    // Check for stored admin session
    const storedKey = sessionStorage.getItem('admin_key');
    const storedAuth = sessionStorage.getItem('admin_authenticated');
    
    if (storedKey && storedAuth === 'true') {
      setAdminKey(storedKey);
      setIsAuthenticated(true);
      initializeSupabase(storedKey);
    }
  }, []);

  const initializeSupabase = (key: string) => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const serviceKey = import.meta.env.VITE_SUPABASE_SERVICE_KEY || key;
    
    if (supabaseUrl && serviceKey) {
      const supabase = createClient(supabaseUrl, serviceKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      });
      setSupabaseAdmin(supabase);
    }
  };

  const login = async (key: string): Promise<boolean> => {
    try {
      // Verify admin key with backend
      const response = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Key': key
        }
      });

      if (response.ok) {
        setAdminKey(key);
        setIsAuthenticated(true);
        sessionStorage.setItem('admin_key', key);
        sessionStorage.setItem('admin_authenticated', 'true');
        initializeSupabase(key);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Admin login error:', error);
      return false;
    }
  };

  const logout = () => {
    setAdminKey(null);
    setIsAuthenticated(false);
    setSupabaseAdmin(null);
    sessionStorage.removeItem('admin_key');
    sessionStorage.removeItem('admin_authenticated');
  };

  return (
    <AdminContext.Provider value={{
      isAuthenticated,
      login,
      logout,
      adminKey,
      supabaseAdmin
    }}>
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (context === undefined) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
}
