import { getData, withScope } from "./domain";

export const getDashboardOverview = (params = {}, options) =>
  getData("/api/dashboard/overview", withScope(params), options);