import { getData, postData, withScope } from "./domain";

export const addFeriwalaPurchase = (payload = {}, options) =>
  postData("/api/feriwala/add", withScope(payload), options);
export const listFeriwalaPurchases = (params = {}, options) =>
  getData("/api/feriwala/list", withScope(params), options);
export const recordFeriwalaWithdrawal = (payload = {}, options) =>
  postData("/api/feriwala/withdrawal", withScope(payload), options);
export const getFeriwalaBalance = (params = {}, options) =>
  getData("/api/feriwala/balance", withScope(params), options);
export const listFeriwalaBalances = (params = {}, options) =>
  getData("/api/feriwala/balances", withScope(params), options);
export const getFeriwalaLedger = (params = {}, options) =>
  getData("/api/feriwala/ledger", withScope(params), options);