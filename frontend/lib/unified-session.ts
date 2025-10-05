/**
 * Unified Session State Manager
 * Provides consistent session state management using the unified data manager
 */

import { unifiedData } from './unified-data';
import { BuilderState } from './state';

export class UnifiedSessionManager {
  private static instance: UnifiedSessionManager;

  private constructor() {}

  public static getInstance(): UnifiedSessionManager {
    if (!UnifiedSessionManager.instance) {
      UnifiedSessionManager.instance = new UnifiedSessionManager();
    }
    return UnifiedSessionManager.instance;
  }

  /**
   * Get session state
   */
  async getState(sessionId: string): Promise<BuilderState | null> {
    try {
      const state = await unifiedData.get<BuilderState>('session_state', sessionId, ['api']);
      return state;
    } catch (error) {
      console.warn(`Session get failed for ${sessionId}:`, (error as Error)?.message);
      return null;
    }
  }

  /**
   * Set session state
   */
  async setState(sessionId: string, state: BuilderState): Promise<void> {
    try {
      await unifiedData.save('session_state', sessionId, state, 'application');
    } catch (error) {
      console.warn(`Session set failed for ${sessionId}:`, (error as Error)?.message);
    }
  }

  /**
   * Delete session state
   */
  async deleteState(sessionId: string): Promise<void> {
    try {
      await unifiedData.delete('session_state', sessionId);
    } catch (error) {
      console.warn(`Session delete failed for ${sessionId}:`, (error as Error)?.message);
    }
  }

  /**
   * Get all session states
   */
  async getAllStates(): Promise<{ sessionId: string; state: BuilderState }[]> {
    try {
      const allStates = await unifiedData.getAll<BuilderState>('session_state');
      return allStates.map((state, index) => ({
        sessionId: `session_${index}`,
        state
      }));
    } catch (error) {
      console.warn(`Get all sessions failed:`, (error as Error)?.message);
      return [];
    }
  }

  /**
   * Clean up old sessions
   */
  async cleanupOldSessions(maxAge: number = 7 * 24 * 60 * 60 * 1000): Promise<void> {
    try {
      // This would be implemented with a database query to delete old sessions
      // For now, we'll just log that cleanup would happen
      console.log(`Session cleanup would run for sessions older than ${maxAge}ms`);
    } catch (error) {
      console.warn(`Session cleanup failed:`, (error as Error)?.message);
    }
  }
}

// Export singleton instance
export const unifiedSession = UnifiedSessionManager.getInstance();
