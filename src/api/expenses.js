import { deleteData, encodeId, getData, postData, putData, withScope } from "./domain";

export const listExpenses = (params = {}, options) =>
  getData("/api/expenses/list", withScope(params), options);
export const getExpenseSummary = (params = {}, options) =>
  getData("/api/expenses/summary", withScope(params), options);
export const createExpense = (payload = {}, options) =>
  postData("/api/expenses", withScope(payload), options);
export const updateExpense = (id, payload, options) =>
  putData(`/api/expenses/update/${encodeId(id)}`, payload, options);
export const deleteExpense = (id, options) =>
  deleteData(`/api/expenses/delete/${encodeId(id)}`, options);