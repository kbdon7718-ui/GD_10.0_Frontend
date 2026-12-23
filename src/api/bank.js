import { getData, postData, withScope } from "./domain";

export const listBankAccounts = (params = {}, options) =>
  getData("/api/bank/accounts", withScope(params), options);
export const getBankStatement = (params = {}, options) =>
  getData("/api/bank/statement", withScope(params), options);
export const creditBank = (payload = {}, options) =>
  postData("/api/bank/credit", withScope(payload), options);
export const debitBank = (payload = {}, options) =>
  postData("/api/bank/debit", withScope(payload), options);