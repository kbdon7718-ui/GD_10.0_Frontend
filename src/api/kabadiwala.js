import { getData, postData, withScope } from "./domain";

export const addKabadiwalaPurchase = (payload = {}, options) =>
  postData("/api/kabadiwala/add", withScope(payload), options);
export const recordKabadiwalaPayment = (payload = {}, options) =>
  postData("/api/kabadiwala/withdrawal", withScope(payload), options);
export const listKabadiwalaBalances = (params = {}, options) =>
  getData("/api/kabadiwala/balances", withScope(params), options);
export const getKabadiwalaLedger = (params = {}, options) =>
  getData("/api/kabadiwala/ledger", withScope(params), options);
export const listKabadiwalaOwnerEntries = (params = {}, options) =>
  getData("/api/kabadiwala/owner-list", withScope(params), options);
export const listKabadiwalaPurchases = (params = {}, options) =>
  getData("/api/kabadiwala/list", withScope(params), options);