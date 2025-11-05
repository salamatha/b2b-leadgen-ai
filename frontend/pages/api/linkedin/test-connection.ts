import type { NextApiRequest, NextApiResponse } from "next";
import { database } from "../../../lib/database";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { userId }: { userId: string } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "User ID is required" });
    }

    // Retrieve user's LinkedIn configuration from database using unified connection
    let accessToken, apiBase, apiVersion;
    
    try {
      const result = await database.query(
        'SELECT data FROM unified_data WHERE table_name = $1 AND record_key = $2',
        ['user_configs', `linkedin_${userId}`]
      );

      if (result && Array.isArray(result) && result.length > 0) {
        const userConfig = result[0].data;
        accessToken = userConfig.access_token;
        apiBase = userConfig.api_base || "https://api.linkedin.com/rest";
        apiVersion = userConfig.api_version || "202507";
        console.log(`LinkedIn test using user configuration from database for user ${userId}`);
      } else {
        // Fallback to environment variables
        accessToken = process.env.LINKEDIN_ACCESS_TOKEN;
        apiBase = process.env.LINKEDIN_API_BASE || "https://api.linkedin.com/rest";
        apiVersion = process.env.LINKEDIN_API_VERSION || "202507";
        console.log(`LinkedIn test using environment variables for user ${userId}`);
      }
    } catch (dbError) {
      console.warn('Failed to retrieve from database, using environment fallback:', dbError);
      // Fallback to environment variables
      accessToken = process.env.LINKEDIN_ACCESS_TOKEN;
      apiBase = process.env.LINKEDIN_API_BASE || "https://api.linkedin.com/rest";
      apiVersion = process.env.LINKEDIN_API_VERSION || "202507";
    }

    if (!accessToken) {
      return res.status(400).json({ 
        error: "LinkedIn access token not configured. Please configure it in the settings first." 
      });
    }

    // Test LinkedIn API connection
    try {
      const testUrl = `${apiBase}/v${apiVersion}/userinfo`;
      const response = await fetch(testUrl, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Restli-Protocol-Version": "2.0.0"
        }
      });

      if (response.ok) {
        const userInfo = await response.json();
        console.log("LinkedIn API test successful for user:", userId);
        
        res.status(200).json({ 
          success: true, 
          message: "LinkedIn API connection successful",
          user_info: {
            id: userInfo.id,
            email: userInfo.email,
            name: userInfo.name
          }
        });
      } else {
        const errorData = await response.text();
        console.error("LinkedIn API test failed:", response.status, errorData);
        
        res.status(400).json({ 
          error: `LinkedIn API connection failed: ${response.status} ${response.statusText}`,
          details: errorData
        });
      }
    } catch (fetchError: any) {
      console.error("LinkedIn API test network error:", fetchError);
      
      res.status(500).json({ 
        error: "Network error testing LinkedIn API connection",
        details: fetchError.message
      });
    }

  } catch (error: any) {
    console.error("LinkedIn connection test error:", error);
    res.status(500).json({ error: error.message || "Failed to test LinkedIn connection" });
  }
}
