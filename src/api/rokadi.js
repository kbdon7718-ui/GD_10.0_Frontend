import { getData, postData, withScope } from "./domain";

export const listRokadiAccounts = (params = {}, options) => getData("/api/rokadi/accounts", withScope(params), options);
export const addManualRokadiCredit = (payload = {}, options) => postData("/api/rokadi/add-manual", withScope(payload), options);
export const debitRokadi = (payload = {}, options) => postData("/api/rokadi/debit", withScope(payload), options);
export const addRokadiTransaction = (payload = {}, options) => postData("/api/rokadi/add", withScope(payload), options);
export const listBankRokadiHistory = (params = {}, options) => getData("/api/rokadi/history/bank", withScope(params), options);
export const listCashRokadiHistory = (params = {}, options) => getData("/api/rokadi/history/cash", withScope(params), options);