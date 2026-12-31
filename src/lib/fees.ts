/**
 * ZUNO's fee: one percentage for every deal, with a minimum, split 50/50.
 *
 * Single source of truth for the website. The server charges real deals with
 * calculate_fees() in zuno-backend/app/utils/helpers.py: change both together.
 */

/** Total fee as a percentage of the price. */
export const FEE_PERCENT = 5;
/** What the buyer and the seller each pay, as a percentage of the price. */
export const HALF_FEE_PERCENT = FEE_PERCENT / 2;
/** Smallest total fee on any deal, in KES. */
export const MIN_FEE_KES = 30;
/** Smallest deal, in KES. */
export const MIN_DEAL_KES = 200;
/** M-Pesa payouts can't be smaller than this, in KES. */
export const MIN_PAYOUT_KES = 10;
/** Below this price the minimum fee applies instead of the percentage. */
export const MIN_FEE_BELOW_KES = (MIN_FEE_KES * 100) / FEE_PERCENT;

/** Whole shillings, rounded exactly as the server rounds them. */
export function calculateFlatFee(itemPrice: number) {
  const price = Math.max(0, Math.round(itemPrice));
  const totalFeeAmount =
    price > 0 ? Math.max(MIN_FEE_KES, Math.floor((price * FEE_PERCENT) / 100 + 0.5)) : 0;
  const buyerFeeShare = Math.ceil(totalFeeAmount / 2);
  const sellerFeeShare = totalFeeAmount - buyerFeeShare;

  return {
    itemPrice: price,
    totalFeeAmount,
    buyerFeeShare,
    sellerFeeShare,
    buyerDeposit: price + buyerFeeShare,
    sellerPayout: Math.max(0, price - sellerFeeShare),
  };
}
