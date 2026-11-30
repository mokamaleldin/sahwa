import {createCertificateTemplateHandler} from "../../../../server/certificate-template-api.js";
import {stores} from "../../../../server/platform/stores.js";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handler=createCertificateTemplateHandler(stores);
export const GET=handler;
export const POST=handler;
