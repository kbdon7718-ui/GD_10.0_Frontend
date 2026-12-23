import { deleteData, encodeId, getData, postData, putData, withScope } from "./domain";

export const addTruck = (payload = {}, options) =>
  postData("/api/truck/add", withScope(payload), options);
export const listTrucks = (params = {}, options) =>
  getData("/api/truck/all", withScope(params), options);
export const updateTruck = (id, payload, options) =>
  putData(`/api/truck/update/${encodeId(id)}`, payload, options);
export const deleteTruck = (id, options) =>
  deleteData(`/api/truck/delete/${encodeId(id)}`, options);