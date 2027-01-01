import { API_BASE } from "../utils/env";
import { authHeaderFor, secureRequest } from "../utils/networkCrypto";

function extractErrMessage(data, fallback) {
  if (!data || typeof data !== "object") return fallback;
  if (data.detail) return Array.isArray(data.detail) ? data.detail.join(" ") : String(data.detail);
  for (const val of Object.values(data)) {
    if (Array.isArray(val) && val.length > 0) return String(val[0]);
    if (typeof val === "string" && val.trim()) return val;
  }
  return fallback;
}

function apiErr(message, status, code = "") {
  const e = new Error(message);
  e.status = status || 0;
  e.code = code || "";
  return e;
}

export async function fetchPublicVerifyId(code) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/verify/${encodeURIComponent(code)}/`,
    { apiBase: API_BASE }
  );
  if (!ok) throw apiErr(data.detail || "Credential not found.", status);
  return data;
}

export async function fetchSecurityConfig() {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/security-config/`, {
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not load security configuration.", status);
  return data;
}

export async function employeeLogin(email, password, cfTurnstileToken = "") {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/login/`, {
    method: "POST",
    bodyObj: {
      email,
      password,
      ...(cfTurnstileToken ? { cf_turnstile_token: cfTurnstileToken } : {}),
    },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Invalid employee credentials.", status);
  return data;
}

export async function employeeMfaVerifyInitial(mfaChallengeToken, otp) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/mfa/verify-initial/`, {
    method: "POST",
    bodyObj: { mfa_challenge_token: mfaChallengeToken, otp },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Invalid 1st authenticator code.", status);
  return data;
}

export async function employeeMfaConfirmSetup(payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/mfa/confirm-setup/`, {
    method: "POST",
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not confirm MFA enrollment.", status);
  return data;
}

export async function employeeMfaVerify(mfaChallengeToken, otp) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/mfa/verify/`, {
    method: "POST",
    bodyObj: { mfa_challenge_token: mfaChallengeToken, otp },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Invalid authenticator code.", status);
  return data;
}

export async function employeeMfaUnlock(token, otp) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/mfa/unlock/`, {
    method: "POST",
    token,
    bodyObj: { otp },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Invalid 6-digit authenticator code.", status);
  return data;
}

export async function employeeForgotPassword(email, cfTurnstileToken = "") {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/forgot-password/`, {
    method: "POST",
    bodyObj: {
      email,
      ...(cfTurnstileToken ? { cf_turnstile_token: cfTurnstileToken } : {}),
    },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not send password reset OTP.", status);
  return data;
}

export async function fetchAvatarDataUrl(token) {
  if (!token) return "";
  const { ok, data } = await secureRequest(`${API_BASE}/employees/me/avatar-data/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) return "";
  return data?.data_url || "";
}

export async function employeeResetPassword(payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/reset-password/`, {
    method: "POST",
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Password reset failed.", status);
  return data;
}

export async function employeeChangePassword(token, currentPassword, newPassword, confirmPassword) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/auth/change-password/`, {
    method: "POST",
    token,
    bodyObj: {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: confirmPassword,
    },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not update password.", status);
  return data;
}

export async function submitEmployeeOnboarding(token, formData) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/onboarding/submit/`, {
    method: "POST",
    token,
    rawBody: formData,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Please complete all required onboarding fields.", status, data?.code);
  return data;
}

export async function fetchEmployeeWorkspace(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/me/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (status === 401) window.dispatchEvent(new CustomEvent("gbt:employee-unauthorized"));
  if (!ok) {
    throw apiErr(data.detail || "Failed to load workspace.", status, data?.code);
  }
  return data;
}

export async function updateMyProfile(token, formDataOrObj) {
  const isFd = formDataOrObj instanceof FormData;
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/me/`, {
    method: "PATCH",
    token,
    ...(isFd ? { rawBody: formDataOrObj } : { bodyObj: formDataOrObj, encryptRequest: true }),
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not update profile.", status);
  return data;
}

export function detectClientDeviceType() {
  if (typeof window === "undefined") return { device_type: "desktop", viewport_width: 1280 };
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const isMobileUa =
    Boolean(typeof navigator !== "undefined" && navigator.userAgentData?.mobile) ||
    /android|iphone|ipad|ipod|mobile|webos|blackberry|iemobile|opera mini/i.test(ua);
  const w = Number(window.innerWidth || 1280);
  return {
    device_type: isMobileUa || w < 768 ? "mobile" : "desktop",
    viewport_width: w,
  };
}

export async function punchAttendance(token, payload) {
  const deviceMeta = detectClientDeviceType();
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/attendance/`, {
    method: "POST",
    token,
    bodyObj: { ...payload, ...deviceMeta },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Attendance punch failed.", status);
  return data;
}

export async function fetchAttendanceMonth(token, month) {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/attendance/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to fetch attendance calendar.", status);
  return data;
}

export async function submitAttendanceRequest(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/attendance/requests/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to submit attendance request.", status);
  return data.request;
}

export async function fetchWorkHub(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/work-logs/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to load work hub."), status);
  return data;
}

export async function createWorkAssignment(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/work-assignments/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to assign work."), status);
  return data;
}

export async function updateWorkAssignmentStatus(token, assignmentId, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/work-assignments/${assignmentId}/status/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to update work status."), status);
  return data.assignment;
}

export async function createWorkLog(token, formDataOrObj) {
  const isFd = formDataOrObj instanceof FormData;
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/work-logs/`, {
    method: "POST",
    token,
    ...(isFd ? { rawBody: formDataOrObj } : { bodyObj: formDataOrObj, encryptRequest: true }),
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to submit work report."), status);
  return data;
}

export async function updateWorkLog(token, logId, formDataOrObj) {
  const isFd = formDataOrObj instanceof FormData;
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/work-logs/${logId}/`, {
    method: "PATCH",
    token,
    ...(isFd ? { rawBody: formDataOrObj } : { bodyObj: formDataOrObj, encryptRequest: true }),
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to update work report."), status);
  return data;
}

export async function uploadWorkLogAttachments(token, logId, files) {
  const fd = new FormData();
  for (const f of files) {
    fd.append("attachments", f);
  }
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/work-logs/${logId}/attachments/`,
    {
      method: "POST",
      token,
      rawBody: fd,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to upload attachments."), status);
  return data;
}

export async function verifyWorkLog(token, logId, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/work-logs/${logId}/verify/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to verify work report."), status);
  return data;
}

export async function verifyWorkAttachment(token, attachmentId, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/work-logs/attachments/${attachmentId}/verify/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(extractErrMessage(data, "Failed to verify document."), status);
  return data;
}

export async function fetchWorkAttachmentBlob(token, attachmentId, inline = true) {
  const res = await fetch(
    `${API_BASE}/employees/work-logs/attachments/${attachmentId}/download/?inline=${inline ? 1 : 0}`,
    {
      headers: {
        ...authHeaderFor(token),
      },
    }
  );
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw apiErr(extractErrMessage(errData, "Could not load document."), res.status);
  }
  const blob = await res.blob();
  return {
    blob,
    url: URL.createObjectURL(blob),
    contentType: res.headers.get("Content-Type") || blob.type || "application/octet-stream",
  };
}

export async function applyLeave(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/leaves/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to apply leave.", status);
  return data;
}

export async function managerFetchWorkspace(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/manager/team/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to fetch team workspace.", status);
  return data;
}

export async function managerReviewLeave(token, pk, decision, comment) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/manager/leaves/${pk}/review/`,
    {
      method: "POST",
      token,
      bodyObj: { decision, comment },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Failed to submit manager review.", status);
  return data.leave;
}

// ==============================================================================
// INTERNAL HR & ADMIN APIs
// ==============================================================================

export async function hrFetchStaffData(token, q = "") {
  const qs = q ? `?q=${encodeURIComponent(q)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/staff/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "HR access required.", status);
  return {
    staff: data.staff || [],
    live_summary: data.live_summary || null,
    managers: data.managers || [],
    reporting_options: data.reporting_options || {
      tls: [],
      deputy_managers: [],
      managers: [],
      hods: [],
      hrs: [],
    },
  };
}

export async function hrFetchStaffDetail(token, pk, month = "") {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/staff/${pk}/${qs}`,
    {
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not load employee details.", status);
  return data;
}

export async function hrFetchStaff(token, q = "") {
  const res = await hrFetchStaffData(token, q);
  return res.staff;
}

export async function hrCreateStaff(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/staff/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not onboard staff member.", status);
  return data;
}

export async function hrResendOnboarding(token, pk) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/staff/${pk}/resend-onboarding/`,
    {
      method: "POST",
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not resend onboarding credentials.", status);
  return data;
}

export async function hrDispatchOnboarding(token, pk) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/staff/${pk}/dispatch-onboarding/`,
    {
      method: "POST",
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not check SES & dispatch onboarding mail.", status);
  return data;
}

export async function hrResetEmployeeMfa(token, pk) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/staff/${pk}/reset-mfa/`,
    {
      method: "POST",
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not reset employee MFA.", status);
  return data;
}

export async function hrUpdateStaff(token, pk, payloadOrFd) {
  const isFd = payloadOrFd instanceof FormData;
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/staff/${pk}/`, {
    method: "PATCH",
    token,
    ...(isFd ? { rawBody: payloadOrFd } : { bodyObj: payloadOrFd, encryptRequest: true }),
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not update employee.", status);
  return data.employee;
}

export async function executivePromoteStaff(token, pk, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/executive/promote/${pk}/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not apply promotion or rank change.", status);
  return data;
}

export async function hrFetchLeaves(token, statusFilter = "all") {
  const qs = statusFilter && statusFilter !== "all" ? `?status=${statusFilter}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/leaves/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to fetch leave requests.", status);
  return data.leaves || [];
}

export async function hrDecideLeave(token, pk, statusVal, reviewNote = "") {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/leaves/${pk}/`, {
    method: "PATCH",
    token,
    bodyObj: { status: statusVal, review_note: reviewNote },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to update leave decision.", status);
  return data.leave;
}

export async function hrSendLeaveToManager(token, pk, managerId) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/leaves/${pk}/send-to-manager/`,
    {
      method: "POST",
      token,
      bodyObj: { manager_id: managerId },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not route leave to manager.", status);
  return data.leave;
}

export async function hrFetchAttendance(token, date = "") {
  const qs = date ? `?date=${encodeURIComponent(date)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/attendance/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load attendance.", status);
  return data.records || [];
}

export async function hrMarkAttendance(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/attendance/mark/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to update employee attendance.", status);
  return data.record;
}

export async function hrFetchAttendanceRequests(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/attendance-requests/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load attendance requests.", status);
  return data.requests || [];
}

export async function hrDecideAttendanceRequest(token, pk, statusVal, reviewNote = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/attendance-requests/${pk}/`,
    {
      method: "PATCH",
      token,
      bodyObj: { status: statusVal, review_note: reviewNote },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Failed to process attendance request.", status);
  return data.request;
}

export async function hrFetchHolidays(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/holidays/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load holidays.", status);
  return data.holidays || [];
}

export async function hrSaveHoliday(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/holidays/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to save holiday.", status);
  return data.holiday;
}

export async function hrPreviewPayout(token, employeeId, month) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/payouts/preview/?employee_id=${encodeURIComponent(
      employeeId
    )}&month=${encodeURIComponent(month)}`,
    {
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not preview payroll.", status);
  return data.preview;
}

export async function hrFetchPayouts(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/payouts/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to fetch payouts.", status);
  return data.payouts || [];
}

export async function hrReleasePayout(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/payouts/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to release payout.", status);
  return data.payout;
}

export async function hrApproveOvertime(token, recordId, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/attendance/${recordId}/overtime/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Failed to update overtime approval.", status);
  return data.record;
}

// ==============================================================================
// TICKETS & NOTIFICATIONS APIs
// ==============================================================================

export async function fetchMyTickets(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/tickets/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load tickets.", status);
  return data.tickets || [];
}

export async function createTicket(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/tickets/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not submit ticket.", status);
  return data.ticket;
}

export async function replyTicket(token, ticketId, message) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/tickets/${ticketId}/`, {
    method: "POST",
    token,
    bodyObj: { message },
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not post reply.", status);
  return data.ticket;
}

export async function hrFetchTickets(token, statusFilter = "all") {
  const qs = statusFilter && statusFilter !== "all" ? `?status=${encodeURIComponent(statusFilter)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/hr/tickets/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load HR ticket queue.", status);
  return data.tickets || [];
}

export async function transferTicket(token, ticketId, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/tickets/${ticketId}/transfer/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not transfer ticket.", status);
  return data.ticket;
}

export async function decideTicket(token, ticketId, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/tickets/${ticketId}/decide/`,
    {
      method: "POST",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not update ticket decision.", status);
  return data.ticket;
}

export async function fetchNotifications(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/notifications/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load notifications.", status);
  return data;
}

export async function markNotificationsRead(token, notificationId = null, sectionFilter = null) {
  const bodyObj = notificationId
    ? { notification_id: notificationId }
    : sectionFilter
    ? {
        ...(sectionFilter.linkPath ? { link_path: sectionFilter.linkPath } : {}),
        ...(sectionFilter.linkPaths ? { link_paths: sectionFilter.linkPaths } : {}),
        ...(sectionFilter.notifType ? { notif_type: sectionFilter.notifType } : {}),
        ...(sectionFilter.notifTypes ? { notif_types: sectionFilter.notifTypes } : {}),
      }
    : {};
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/notifications/`, {
    method: "POST",
    token,
    bodyObj,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Failed to mark read.", status);
  return data;
}

export async function fetchInternalMailDirectory(token, q = "") {
  const qs = q ? `?q=${encodeURIComponent(q)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/mails/directory/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load internal mail directory.", status);
  return data;
}

export async function fetchOfficialMails(token, { folder = "", category = "", q = "" } = {}) {
  const params = new URLSearchParams();
  if (folder) params.set("folder", folder);
  if (category && category !== "all") params.set("category", category);
  if (q && q.trim()) params.set("q", q.trim());
  const suffix = params.toString() ? `?${params.toString()}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/mails/${suffix}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(data.detail || "Failed to load internal mails.", status);
  if (folder) return data;
  return data.mails || [];
}

export async function sendInternalMail(token, payload) {
  const attachments = Array.isArray(payload.attachments) ? payload.attachments : [];
  let reqOptions;
  if (attachments.length > 0) {
    const fd = new FormData();
    if (payload.draft_id) fd.append("draft_id", String(payload.draft_id));
    if (payload.is_draft) fd.append("is_draft", "true");
    fd.append("to_emails", JSON.stringify(payload.to_emails || []));
    fd.append("cc_emails", JSON.stringify(payload.cc_emails || []));
    fd.append("bcc_emails", JSON.stringify(payload.bcc_emails || []));
    fd.append("subject", payload.subject || "");
    fd.append("body", payload.body || "");
    fd.append("category", payload.category || "general");
    attachments.forEach((f) => fd.append("attachments", f));
    reqOptions = { method: "POST", token, rawBody: fd, encryptResponse: true, apiBase: API_BASE };
  } else {
    reqOptions = {
      method: "POST",
      token,
      bodyObj: {
        ...(payload.draft_id ? { draft_id: payload.draft_id } : {}),
        ...(payload.is_draft ? { is_draft: true } : {}),
        to_emails: payload.to_emails || [],
        cc_emails: payload.cc_emails || [],
        bcc_emails: payload.bcc_emails || [],
        subject: payload.subject || "",
        body: payload.body || "",
        category: payload.category || "general",
      },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    };
  }
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/mails/`, reqOptions);
  if (!ok) throw apiErr(extractErrMessage(data, "Could not send mail."), status);
  return data.mail;
}

export async function replyOfficialMail(token, mailId, payloadOrBody) {
  const payload =
    typeof payloadOrBody === "string"
      ? { body: payloadOrBody, reply_type: "reply" }
      : payloadOrBody || {};
  const attachments = Array.isArray(payload.attachments) ? payload.attachments : [];
  let reqOptions;
  if (attachments.length > 0) {
    const fd = new FormData();
    fd.append("body", payload.body || "");
    fd.append("reply_type", payload.reply_type || "reply");
    if (payload.to_emails) fd.append("to_emails", JSON.stringify(payload.to_emails));
    if (payload.cc_emails) fd.append("cc_emails", JSON.stringify(payload.cc_emails));
    attachments.forEach((f) => fd.append("attachments", f));
    reqOptions = { method: "POST", token, rawBody: fd, encryptResponse: true, apiBase: API_BASE };
  } else {
    reqOptions = {
      method: "POST",
      token,
      bodyObj: {
        body: payload.body || "",
        reply_type: payload.reply_type || "reply",
        ...(payload.to_emails ? { to_emails: payload.to_emails } : {}),
        ...(payload.cc_emails ? { cc_emails: payload.cc_emails } : {}),
      },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    };
  }
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/mails/${mailId}/reply/`,
    reqOptions
  );
  if (!ok) throw apiErr(extractErrMessage(data, "Could not send mail reply."), status);
  return data.mail;
}

export async function updateMailState(token, mailId, action) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/mails/${mailId}/state/`,
    {
      method: "POST",
      token,
      bodyObj: { action },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Failed to update mail state.", status);
  return data;
}

export async function bulkUpdateMailState(token, mailIds, action) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/mails/bulk-state/`,
    {
      method: "POST",
      token,
      bodyObj: { mail_ids: mailIds, action },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Failed to update mails.", status);
  return data;
}

export async function fetchMailAttachmentBlob(token, attachmentId, inline = true) {
  const res = await fetch(
    `${API_BASE}/employees/mails/attachments/${attachmentId}/download/?inline=${inline ? 1 : 0}`,
    {
      headers: { ...authHeaderFor(token) },
    }
  );
  if (!res.ok) {
    throw apiErr("Could not download mail attachment.", res.status);
  }
  const blob = await res.blob();
  return {
    blob,
    url: URL.createObjectURL(blob),
    contentType: res.headers.get("Content-Type") || blob.type || "application/octet-stream",
  };
}

export async function hrFetchProfileRequests(token) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/profile-requests/`,
    {
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Failed to load profile update requests.", status);
  return data.profile_requests || [];
}

export async function hrDecideProfileRequest(token, requestId, statusChoice, reviewNote = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/profile-requests/${requestId}/`,
    {
      method: "PATCH",
      token,
      bodyObj: { status: statusChoice, review_note: reviewNote },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not update profile request.", status);
  return data.profile_request;
}


// ==============================================================================
// DISCIPLINE, MANAGER CONTROLS & BLOGS APIs
// ==============================================================================

export async function fetchDisciplineSummary(token) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/discipline/`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(data.detail || "Could not load warnings and discipline summary.", status);
  return data;
}

export async function managerReviewAttendanceRequest(token, pk, decision, reviewNote = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/manager/attendance-requests/${pk}/review/`,
    {
      method: "POST",
      token,
      bodyObj: { status: decision, review_note: reviewNote },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not update late check-in request.", status);
  return data.request;
}

export async function managerUnsuspendEmployee(token, pk, note = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/manager/staff/${pk}/unsuspend/`,
    {
      method: "POST",
      token,
      bodyObj: { note },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not remove account suspension.", status);
  return data;
}

export async function managerRemoveWarning(token, warningId, note = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/manager/warnings/${warningId}/remove/`,
    {
      method: "POST",
      token,
      bodyObj: { note },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not remove employee warning.", status);
  return data;
}

export async function fetchBlogPosts(token, { platform = "all", q = "" } = {}) {
  const qs = new URLSearchParams();
  if (platform && platform !== "all") qs.set("platform", platform);
  if (q && q.trim()) qs.set("q", q.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/blogs/${suffix}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(data.detail || "Could not load blog posts.", status);
  return data.posts || [];
}

export async function createBlogPost(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/blogs/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not create blog post.", status);
  return data.post;
}

export async function updateBlogPost(token, pk, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/blogs/${pk}/`, {
    method: "PATCH",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not update blog post.", status);
  return data.post;
}

export async function deleteBlogPost(token, pk) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/blogs/${pk}/`, {
    method: "DELETE",
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not delete blog post.", status);
  return true;
}

// ==============================================================================
// ONBOARDING VERIFICATION, HOLIDAYS (CASUAL/OPTIONAL), CALENDAR & TEAM CALENDARS
// ==============================================================================

export async function hrFetchOnboardingReviews(token, statusFilter = "") {
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/onboarding-reviews/${qs}`,
    { token, encryptResponse: true, apiBase: API_BASE, dedupe: false }
  );
  if (!ok) throw apiErr(data.detail || "Could not load onboarding reviews.", status);
  return data.submissions || [];
}

export async function hrReviewOnboardingSubmission(token, pk, payload) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/onboarding-reviews/${pk}/`,
    {
      method: "PATCH",
      token,
      bodyObj: payload,
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not submit onboarding review.", status);
  return data;
}

export async function fetchCompanyHolidays(token, year = "") {
  const qs = year ? `?year=${encodeURIComponent(year)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/holidays/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(data.detail || "Could not load company holidays.", status);
  return data;
}

export async function saveCompanyHoliday(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/holidays/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not save holiday.", status);
  return data.holiday;
}

export async function deleteCompanyHoliday(token, pk) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/holidays/${pk}/`, {
    method: "DELETE",
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not delete holiday.", status);
  return true;
}

export async function applyOptionalHoliday(token, holidayId, reason = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/holidays/optional-requests/`,
    {
      method: "POST",
      token,
      bodyObj: { holiday_id: holidayId, reason },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not apply for optional holiday.", status);
  return data.request;
}

export async function withdrawOptionalHoliday(token, pk) {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/holidays/optional-requests/${pk}/`,
    {
      method: "DELETE",
      token,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not withdraw optional holiday request.", status);
  return true;
}

export async function hrFetchOptionalHolidays(token, statusFilter = "") {
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/optional-holidays/${qs}`,
    { token, encryptResponse: true, apiBase: API_BASE, dedupe: false }
  );
  if (!ok) throw apiErr(data.detail || "Could not load optional holiday requests.", status);
  return data.requests || [];
}

export async function hrDecideOptionalHoliday(token, pk, decision, reviewNote = "") {
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/hr/optional-holidays/${pk}/`,
    {
      method: "PATCH",
      token,
      bodyObj: { status: decision, review_note: reviewNote },
      encryptRequest: true,
      encryptResponse: true,
      apiBase: API_BASE,
    }
  );
  if (!ok) throw apiErr(data.detail || "Could not update optional holiday request.", status);
  return data.request;
}

export async function fetchTeamAttendanceCalendar(token, { month = "", employeeId = "" } = {}) {
  const qs = new URLSearchParams();
  if (month) qs.set("month", month);
  if (employeeId) qs.set("employee_id", String(employeeId));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const { ok, status, data } = await secureRequest(
    `${API_BASE}/employees/team/attendance-calendar/${suffix}`,
    { token, encryptResponse: true, apiBase: API_BASE, dedupe: false }
  );
  if (!ok) throw apiErr(data.detail || "Could not load team attendance calendar.", status);
  return data;
}

export async function fetchCompanyCalendar(token, month = "") {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/calendar/${qs}`, {
    token,
    encryptResponse: true,
    apiBase: API_BASE,
    dedupe: false,
  });
  if (!ok) throw apiErr(data.detail || "Could not load calendar.", status);
  return data;
}

export async function createCalendarEvent(token, payload) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/calendar/`, {
    method: "POST",
    token,
    bodyObj: payload,
    encryptRequest: true,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not create calendar event.", status);
  return data.event;
}

export async function deleteCalendarEvent(token, pk) {
  const { ok, status, data } = await secureRequest(`${API_BASE}/employees/calendar/events/${pk}/`, {
    method: "DELETE",
    token,
    encryptResponse: true,
    apiBase: API_BASE,
  });
  if (!ok) throw apiErr(data.detail || "Could not delete calendar event.", status);
  return true;
}
