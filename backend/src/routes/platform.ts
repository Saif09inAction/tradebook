import { Router } from 'express';
import { getPlatformConfig, DEFAULT_PLATFORM_CONFIG } from '../services/platformService.js';
import { isFirebaseAdminReady } from '../config/firebase.js';

export const platformRouter = Router();

// Public safe feature flags for Login, Landing Page, and AppShell banners
platformRouter.get('/status', async (_req, res) => {
  try {
    if (!isFirebaseAdminReady()) {
      res.json(DEFAULT_PLATFORM_CONFIG);
      return;
    }
    const cfg = await getPlatformConfig();
    res.json({
      allowPublicSignup: cfg.allowPublicSignup,
      allowGoogleLogin: cfg.allowGoogleLogin,
      maintenanceMode: cfg.maintenanceMode,
      maintenanceMessage: cfg.maintenanceMessage,
      announcementEnabled: cfg.announcementEnabled,
      announcementMessage: cfg.announcementMessage,
      announcementType: cfg.announcementType,
      aiInsightsEnabled: cfg.aiInsightsEnabled,
      liveMarketQuotesEnabled: cfg.liveMarketQuotesEnabled,
      maxUsersPerWorkspace: cfg.maxUsersPerWorkspace,
      updatedAt: cfg.updatedAt,
    });
  } catch {
    res.json(DEFAULT_PLATFORM_CONFIG);
  }
});
