import { MedusaService, Module } from '@medusajs/framework/utils';
import { AiActionProposal, AiConversationRecord, AiUsageRecord } from './models/index.js';

export const AI_INTEL_MODULE = 'aiIntel';

class AiIntelModuleService extends MedusaService({
  AiConversationRecord,
  AiActionProposal,
  AiUsageRecord,
}) {}

export default Module(AI_INTEL_MODULE, {
  service: AiIntelModuleService,
});

export * from './gemini-retail-engine.js';
export type { AiIntelModuleService };
