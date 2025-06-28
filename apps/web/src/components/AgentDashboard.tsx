import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthProvider';

interface Agent {
  id: string;
  site_id: string;
  domain: string;
  assistant_id: string;
  status: string;
  created_at: string;
  updated_at: string;
  monthly_seconds_used: number;
}

interface Site {
  id: string;
  domain: string;
  company_name: string;
  created_at: string;
}

export function AgentDashboard() {
  const { user } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load agents using the RPC function
      const { data: agentsData, error: agentsError } = await supabase
        .rpc('get_agents', { user_id: user?.id });
      
      if (agentsError) throw agentsError;
      
      // Load sites without agents
      const { data: sitesData, error: sitesError } = await supabase
        .from('sites')
        .select('*')
        .eq('user_id', user?.id);
      
      if (sitesError) throw sitesError;
      
      setAgents(agentsData || []);
      setSites(sitesData || []);
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const createAgent = async (siteId: string, regenerate = false) => {
    try {
      setCreating(siteId);
      setError(null);
      
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not authenticated');
      
      const response = await fetch('/api/create-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ siteId, regenerate })
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to create agent');
      }
      
      // Reload data to show the new agent
      await loadData();
      
    } catch (err) {
      console.error('Error creating agent:', err);
      setError(err instanceof Error ? err.message : 'Failed to create agent');
    } finally {
      setCreating(null);
    }
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    
    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    }
    return `${minutes}m`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const sitesWithoutAgents = sites.filter(site => 
    !agents.some(agent => agent.site_id === site.id)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Voice Agents</h1>
        <p className="mt-2 text-gray-600">
          Manage your AI voice assistants for each website
        </p>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex">
            <div className="text-red-800">
              <strong>Error:</strong> {error}
            </div>
          </div>
        </div>
      )}

      {/* Existing Agents */}
      {agents.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Active Agents</h2>
          <div className="bg-white shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-gray-200">
              {agents.map((agent) => (
                <li key={agent.id} className="px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center">
                        <h3 className="text-lg font-medium text-gray-900">
                          {agent.domain}
                        </h3>
                        <span className={`ml-3 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          agent.status === 'active' 
                            ? 'bg-green-100 text-green-800'
                            : agent.status === 'error'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-gray-100 text-gray-800'
                        }`}>
                          {agent.status}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center text-sm text-gray-500">
                        <span>Assistant ID: {agent.assistant_id}</span>
                        <span className="mx-2">•</span>
                        <span>Usage: {formatDuration(agent.monthly_seconds_used)}</span>
                        <span className="mx-2">•</span>
                        <span>Updated: {formatDate(agent.updated_at)}</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <button
                        onClick={() => createAgent(agent.site_id, true)}
                        disabled={creating === agent.site_id}
                        className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                      >
                        {creating === agent.site_id ? (
                          <>
                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600 mr-2"></div>
                            Regenerating...
                          </>
                        ) : (
                          'Regenerate'
                        )}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Sites without agents */}
      {sitesWithoutAgents.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold text-gray-900 mb-4">
            Create New Agents
          </h2>
          <div className="bg-white shadow overflow-hidden sm:rounded-md">
            <ul className="divide-y divide-gray-200">
              {sitesWithoutAgents.map((site) => (
                <li key={site.id} className="px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h3 className="text-lg font-medium text-gray-900">
                        {site.domain}
                      </h3>
                      <div className="mt-1 text-sm text-gray-500">
                        {site.company_name && (
                          <>
                            <span>{site.company_name}</span>
                            <span className="mx-2">•</span>
                          </>
                        )}
                        <span>Added: {formatDate(site.created_at)}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => createAgent(site.id)}
                      disabled={creating === site.id}
                      className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                    >
                      {creating === site.id ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                          Creating...
                        </>
                      ) : (
                        'Create Agent'
                      )}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {sites.length === 0 && (
        <div className="text-center py-12">
          <div className="text-gray-500">
            <h3 className="text-lg font-medium mb-2">No websites found</h3>
            <p>Add a website first to create voice agents.</p>
          </div>
        </div>
      )}
    </div>
  );
} 