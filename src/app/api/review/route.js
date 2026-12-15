import { createReviewHandler } from "../../../../server/review-api.js";
import { createReviewStore } from "../../../../server/platform/review.js";
import { stores } from "../../../../server/platform/stores.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handler = createReviewHandler(stores, createReviewStore());
export const GET = handler;
export const POST = handler;
