// Every ConvoWins endpoint behind one Edge Function: /functions/v1/whatswins/<route>.
// Each handler checks its own caller (user login, API key, webhook signature or scheduler secret).
import waWebhook from '../wa-webhook/handler.ts'
import waSend from '../wa-send/handler.ts'
import waTemplates from '../wa-templates/handler.ts'
import campaignRun from '../campaign-run/handler.ts'
import waOnboard from '../wa-onboard/handler.ts'
import waHealth from '../wa-health/handler.ts'
import cronTick from '../cron-tick/handler.ts'
import payments from '../payments/handler.ts'
import razorpayWebhook from '../razorpay-webhook/handler.ts'
import billing from '../billing/handler.ts'
import storeWebhook from '../store-webhook/handler.ts'
import leadWebhook from '../lead-webhook/handler.ts'
import integrationsConnect from '../integrations-connect/handler.ts'
import api from '../api/handler.ts'
import apiKeys from '../api-keys/handler.ts'
import teamInvite from '../team-invite/handler.ts'
import formsPublish from '../forms-publish/handler.ts'
import webhooksTest from '../webhooks-test/handler.ts'
import ai from '../ai/handler.ts'

export const routes: Record<string, (req: Request) => Promise<Response>> = {
  'wa-webhook': waWebhook,
  'wa-send': waSend,
  'wa-templates': waTemplates,
  'campaign-run': campaignRun,
  'wa-onboard': waOnboard,
  'wa-health': waHealth,
  'cron-tick': cronTick,
  'payments': payments,
  'razorpay-webhook': razorpayWebhook,
  'billing': billing,
  'store-webhook': storeWebhook,
  'lead-webhook': leadWebhook,
  'integrations-connect': integrationsConnect,
  'api': api,
  'api-keys': apiKeys,
  'team-invite': teamInvite,
  'forms-publish': formsPublish,
  'webhooks-test': webhooksTest,
  'ai': ai,
}

/** Route name = the path segment after "whatswins". */
export function route(req: Request) {
  const parts = new URL(req.url).pathname.split('/')
  const i = parts.indexOf('whatswins')
  return routes[parts[i + 1] ?? '']
}
