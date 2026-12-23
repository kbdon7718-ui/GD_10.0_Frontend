import { deleteData, encodeId, getData, postData, putData, withScope } from "./domain";

export const addLabour = (payload = {}, options) => postData("/api/labour/add", withScope(payload), options);
export const listLabour = (params = {}, options) => getData("/api/labour/all", withScope(params), options);
export const markLabourAttendance = (payload = {}, options) => postData("/api/labour/attendance/mark", withScope(payload), options);
export const getLabourAttendance = (params = {}, options) => getData("/api/labour/attendance/by-date", withScope(params), options);
export const recordLabourWithdrawal = (payload = {}, options) => postData("/api/labour/withdraw", withScope(payload), options);
export const getLabourSalarySummary = (params = {}, options) => getData("/api/labour/salary/summary", withScope(params), options);
export const updateLabour = (id, payload, options) => putData(`/api/labour/${encodeId(id)}`, payload, options);
export const deleteLabour = (id, options) => deleteData(`/api/labour/${encodeId(id)}`, options);
export const getLabourHistory = (id, params = {}, options) => getData(`/api/labour/history/${encodeId(id)}`, withScope(params), options);