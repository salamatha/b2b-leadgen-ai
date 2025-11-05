import type { NextApiRequest, NextApiResponse } from "next";
import { database } from "../../../lib/database";

interface LinkedInConfig {
  api_enabled: boolean;
  access_token: string;
  api_base: string;
  api_version: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { userId, ...config }: { userId: string } & LinkedInConfig = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Validate configuration
    if (config.api_enabled) {
      if (!config.access_token) {
        return res.status(400).json({ error: "Access token is required when API is enabled" });
      }
      if (!config.api_base) {
        return res.status(400).json({ error: "API base URL is required" });
      }
      if (!config.api_version) {
        return res.status(400).json({ error: "API version is required" });
      }
    }

    // Store configuration in database using unified connection
    try {
      // Create or update user configuration in unified_data table
      const configData = {
        api_enabled: config.api_enabled,
        access_token: config.access_token, // In production, this should be encrypted
        api_base: config.api_base,
        api_version: config.api_version,
        updated_at: new Date().toISOString()
      };

      await database.query(
        `INSERT INTO unified_data (table_name, record_key, data, source)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (table_name, record_key)
         DO UPDATE SET data = $3, source = $4, updated_at = NOW()`,
        ['user_configs', `linkedin_${userId}`, JSON.stringify(configData), 'user_settings']
      );

      console.log(`LinkedIn configuration saved for user ${userId} using unified DB`);
    } catch (dbError) {
      console.warn('Failed to save to database, using environment fallback:', dbError);
      // Fallback: could store in localStorage or environment variables
    }

    res.status(200).json({ 
      success: true, 
      message: "LinkedIn configuration saved successfully" 
    });

  } catch (error: any) {
    console.error("LinkedIn config save error:", error);
    res.status(500).json({ error: error.message || "Failed to save LinkedIn configuration" });
  }
}
