import { model } from '@medusajs/framework/utils';

export const AiConversationRecord = model.define('ai_conversation_record', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  title: model.text(),
  language: model.text().default('mr'),
  messages_json: model.json(),
  created_by_uid: model.text(),
});

export const AiActionProposal = model.define('ai_action_proposal', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  conversation_id: model.text(),
  intent: model.text(),
  status: model.text().default('pending_confirmation'),
  confidence: model.number().default(0),
  warnings_json: model.json(),
  human_summary: model.text(),
  payload_json: model.json(),
  payload_hash: model.text(),
  created_by_uid: model.text(),
  expires_at: model.text(),
  executed_ref_id: model.text().nullable(),
  idempotency_key: model.text().nullable(),
});

export const AiUsageRecord = model.define('ai_usage_record', {
  id: model.id().primaryKey(),
  business_id: model.text(),
  day_key: model.text(),
  requests_count: model.number().default(0),
  prompt_tokens: model.number().default(0),
  output_tokens: model.number().default(0),
  estimated_cost_micros: model.number().default(0),
  daily_limit: model.number().default(200),
});
