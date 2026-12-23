import { postData } from "./domain";

export const forwardOffer = (payload, options) =>
  postData("/api/offer", payload, options);