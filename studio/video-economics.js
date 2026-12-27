// Reproducible scenarios, never an invoice or a measured provider charge.
// Rates checked against primary provider pages on 2026-12-21.
export const videoCostDefaults=Object.freeze({
 priceEur:2,usdToEur:.95,infrastructureVat:.19,feeVat:0,refundRate:.02,
 stripeRate:.015,stripeFixedEur:.25,stripeInvoiceRate:.004,playRate:.15,consumerVat:.19,
 cachedUsdPerGB:.03,uncachedUsdPerGB:.09,storageUsdPerGBMonth:.0213,
 sourceMB:50,videoMB:8,posterMB:.2,views:1000,transferredFraction:1,cacheHit:.9,
 deliveryLegs:1,conversionEur:.03,moderationEur:.12,extraOperationalEur:0,
 quotasRemaining:false,channel:'stripe'
});
export function calculateVideoContribution(input={}){
 const o={...videoCostDefaults,...input};
 for(const [k,v]of Object.entries(o))if(typeof v==='number'&&(!Number.isFinite(v)||v<0))throw Error('invalid_cost_assumption:'+k);
 for(const k of ['cacheHit','refundRate','feeVat','playRate','consumerVat','infrastructureVat','stripeRate','stripeInvoiceRate'])if(o[k]>1)throw Error('invalid_cost_assumption:'+k);
 if(o.transferredFraction>3||![1,2].includes(o.deliveryLegs)||!['stripe','google_play'].includes(o.channel))throw Error('invalid_cost_assumption');
 const clientGB=o.videoMB/1000*o.views*o.transferredFraction;
 const storageUncachedGB=clientGB*(1-o.cacheHit),storageCachedGB=clientGB*o.cacheHit;
 // A private authorizing proxy may add an uncached function->viewer leg.
 // Whether both legs are billed must be reconciled with actual project usage.
 const proxyGB=o.deliveryLegs===2?clientGB:0;
 const infrastructureFactor=o.usdToEur*(1+o.infrastructureVat);
 const deliveryEur=o.quotasRemaining?0:(storageUncachedGB*o.uncachedUsdPerGB+storageCachedGB*o.cachedUsdPerGB+proxyGB*o.uncachedUsdPerGB)*infrastructureFactor;
 const storageGB=(o.sourceMB+o.videoMB+o.posterMB)/1000;
 const storageEur=o.quotasRemaining?0:storageGB*o.storageUsdPerGBMonth*infrastructureFactor;
 const sellerGross=o.channel==='google_play'?o.priceEur/(1+o.consumerVat):o.priceEur;
 // One-time Checkout invoice creation is separate from recurring Billing.
 // 0.4%, capped by Stripe; at the fixed 2-EUR product the cap is not reached.
 const invoiceFeeEur=o.channel==='stripe'?o.priceEur*o.stripeInvoiceRate*(1+o.feeVat):0;
 const originalFee=o.channel==='stripe'?o.priceEur*(o.stripeRate+o.stripeInvoiceRate)+o.stripeFixedEur:sellerGross*o.playRate;
 const feeEur=originalFee*(1+o.feeVat);
 // Conservative: original fee is retained on refunds; replace with actual settlement data.
 const expectedRefundEur=sellerGross*o.refundRate;
 const operationalEur=o.conversionEur+o.moderationEur+o.extraOperationalEur;
 const contributionEur=sellerGross-feeEur-expectedRefundEur-storageEur-operationalEur-deliveryEur;
 const beforeTrafficEur=contributionEur+deliveryEur;
 const perViewEur=o.views?deliveryEur/o.views:0;
 return {assumptions:o,clientGB,storageCachedGB,storageUncachedGB,proxyGB,storageGB,
  sellerGross,feeEur,invoiceFeeEur,expectedRefundEur,storageEur,operationalEur,deliveryEur,contributionEur,
  breakEvenViews:perViewEur?Math.max(0,Math.floor(beforeTrafficEur/perViewEur)):null,
  measured:false,incomeTaxIncluded:false,allocatedOrganizationFixedCostEur:null};
}
export function marginalOrganizationEgress({usedUncachedGB=0,usedCachedGB=0,additionalUncachedGB=0,additionalCachedGB=0}={}){
 const cost=(a,b)=>Math.max(0,a-250)*.09+Math.max(0,b-250)*.03;
 for(const n of [usedUncachedGB,usedCachedGB,additionalUncachedGB,additionalCachedGB])if(!Number.isFinite(n)||n<0)throw Error('invalid_egress_assumption');
 return cost(usedUncachedGB+additionalUncachedGB,usedCachedGB+additionalCachedGB)-cost(usedUncachedGB,usedCachedGB);
}

// One recurring payment funds several own-video publications. Payment/Billing
// fees and refund reserve apply once to the subscription, not once per video.
// There is no AI production in this model and no guarantee of positive margin.
export function calculatePrivateSubscriptionContribution(input={}){
 const o={...videoCostDefaults,stripeBillingRate:.007,...input};
 const allowance=o.includedVideos,used=o.usedVideos??allowance;
 if(!Number.isInteger(allowance)||allowance<1||allowance>20||!Number.isInteger(used)||used<0||used>allowance)
  throw Error('invalid_subscription_video_allowance');
 if(!Number.isFinite(o.stripeBillingRate)||o.stripeBillingRate<0||o.stripeBillingRate>1)
  throw Error('invalid_subscription_billing_rate');
 // Reuse the same storage/traffic and processing assumptions as the one-off
 // model, with the per-video payment and refund components explicitly zero.
 const perVideo=calculateVideoContribution({...o,priceEur:0,channel:'stripe',
  stripeFixedEur:0,stripeInvoiceRate:0,refundRate:0});
 // Validate the actual payment assumptions as well, even with no usage yet.
 calculateVideoContribution(o);
 const sellerGross=o.channel==='google_play'?o.priceEur/(1+o.consumerVat):o.priceEur;
 const paymentFeeEur=(o.channel==='stripe'?o.priceEur*o.stripeRate+o.stripeFixedEur:sellerGross*o.playRate)*(1+o.feeVat);
 const billingFeeEur=o.channel==='stripe'?o.priceEur*o.stripeBillingRate*(1+o.feeVat):0;
 const expectedRefundEur=sellerGross*o.refundRate;
 const deliveryEur=perVideo.deliveryEur*used,storageEur=perVideo.storageEur*used,
  operationalEur=perVideo.operationalEur*used;
 const contributionEur=sellerGross-paymentFeeEur-billingFeeEur-expectedRefundEur-deliveryEur-storageEur-operationalEur;
 const marginalViewEur=o.views?perVideo.deliveryEur/o.views:0;
 return {assumptions:{...o,includedVideos:allowance,usedVideos:used},sellerGross,paymentFeeEur,billingFeeEur,
  feeEur:paymentFeeEur+billingFeeEur,invoiceFeeEur:0,expectedRefundEur,
  clientGB:perVideo.clientGB*used,storageGB:perVideo.storageGB*used,deliveryEur,storageEur,operationalEur,contributionEur,
  breakEvenViewsPerVideo:used&&marginalViewEur?Math.max(0,Math.floor((contributionEur+deliveryEur)/(used*marginalViewEur))):null,
  measured:false,incomeTaxIncluded:false,allocatedOrganizationFixedCostEur:null,aiProductionIncluded:false};
}
