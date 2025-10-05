import type { NextApiRequest, NextApiResponse } from "next";
import { database } from "../../../lib/database";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { userId } = req.query;

    if (!userId || typeof userId !== "string") {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Retrieve user's LinkedIn configuration from database using unified connection
    let config;
    
    try {
      const result = await database.query(
        'SELECT data FROM unified_data WHERE table_name = $1 AND record_key = $2',
        ['user_configs', `linkedin_${userId}`]
      );

      if (result && Array.isArray(result) && result.length > 0) {
        const userConfig = result[0].data;
        config = {
          api_enabled: userConfig.api_enabled || false,
          access_token: userConfig.access_token ? "[CONFIGURED]" : "",
          api_base: userConfig.api_base || "https://api.linkedin.com/rest",
          api_version: userConfig.api_version || "202507"
        };
        console.log(`LinkedIn configuration retrieved from database for user ${userId}`);
      } else {
        // Fallback to environment variables if no user config found
        config = {
          api_enabled: !!process.env.LINKEDIN_API_ENABLED || !!process.env.LINKEDIN_ACCESS_TOKEN,
          access_token: process.env.LINKEDIN_ACCESS_TOKEN ? "[CONFIGURED]" : "",
          api_base: process.env.LINKEDIN_API_BASE || "https://api.linkedin.com/rest",
          api_version: process.env.LINKEDIN_API_VERSION || "202507"
        };
        console.log(`LinkedIn configuration fallback to environment for user ${userId}`);
      }
    } catch (dbError) {
      console.warn('Failed to retrieve from database, using environment fallback:', dbError);
      // Fallback to environment variables
      config = {
        api_enabled: !!process.env.LINKEDIN_API_ENABLED || !!process.env.LINKEDIN_ACCESS_TOKEN,
        access_token: process.env.LINKEDIN_ACCESS_TOKEN ? "[CONFIGURED]" : "",
        api_base: process.env.LINKEDIN_API_BASE || "https://api.linkedin.com/rest",
        api_version: process.env.LINKEDIN_API_VERSION || "202507"
      };
    }

    res.status(200).json({ 
      success: true, 
      config 
    });

  } catch (error: any) {
    console.error("LinkedIn config get error:", error);
    res.status(500).json({ error: error.message || "Failed to retrieve LinkedIn configuration" });
  }
}
