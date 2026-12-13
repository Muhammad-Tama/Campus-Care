import { env } from "../config/env.js";
import { formatCampusSchedule } from "./date.js";

export function buildUploadUrl(relativePath, req) {
  if (!relativePath) return "";
  if (/^(https?:\/\/|data:)/i.test(relativePath)) return relativePath;
  const base = env.publicBaseUrl || `${req.protocol}://${req.get("host")}`;
  return `${base}/uploads/${relativePath.replace(/^\/+/, "")}`;
}

export function serializeUser(row, req, { publicOnly = false } = {}) {
  const avatar = buildUploadUrl(row.avatar_path, req);
  if (publicOnly) {
    return {
      id: row.id,
      name: row.name,
      role: row.role,
      active: row.active,
      avatar,
      ...(row.role === "Petugas" ? { skills: row.skills || "" } : {}),
    };
  }
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    active: row.active,
    mustChangePassword: Boolean(row.must_change_password),
    phone: row.phone || "",
    avatar,
  };
  if (row.role === "Admin") user.jobTitle = row.job_title || "";
  if (row.role === "Petugas") user.skills = row.skills || "";
  if (row.role === "Pelapor") {
    user.reporterType = row.reporter_type || "";
    user.academicId = row.academic_id || "";
    user.faculty = row.faculty || "";
    user.program = row.program || "";
  }
  return user;
}

export function serializeNotification(row, fallbackDetails = {}) {
  let details = fallbackDetails;
  if (row.body && row.body.startsWith("{")) {
    try {
      const parsed = JSON.parse(row.body);
      if (parsed && typeof parsed === "object" && parsed.details) {
        details = parsed.details;
      }
    } catch {
      // Keep fallback details if body is plain text
    }
  }
  return {
    id: String(row.id),
    reportId: row.report_id,
    recipient: {
      id: row.recipient_id,
      role: row.recipient_role,
    },
    type: row.type,
    eventId: String(row.id),
    time: new Date(row.created_at).toISOString(),
    read: Boolean(row.is_read),
    details,
  };
}

export function serializeReport(reportRow, extras, req) {
  const {
    categoryName,
    buildingId,
    floorId,
    activeAssignment,
    latestAssignment,
    currentSchedule,
    completion,
    rating,
    pastOfficerIds,
    timeline,
    comments,
  } = extras;

  const currentOrLatest = activeAssignment || latestAssignment;
  let staff = "";
  let assignment = "";
  if (activeAssignment) {
    staff = activeAssignment.officer_id;
    assignment = activeAssignment.status; // 'offered' or 'accepted'
  } else if (latestAssignment) {
    if (latestAssignment.status === "completed") {
      staff = latestAssignment.officer_id;
      assignment = "accepted";
    } else if (latestAssignment.status === "cancelled") {
      staff = latestAssignment.officer_id;
      assignment = "accepted";
    } else if (latestAssignment.status === "declined") {
      staff = "";
      assignment = "declined";
    }
  }

  return {
    id: reportRow.id,
    owner: reportRow.owner_id,
    category: categoryName,
    facilityName: reportRow.facility_name,
    title: reportRow.title,
    description: reportRow.description,
    status: reportRow.status,
    verified: Boolean(reportRow.verified),
    created: new Date(reportRow.created_at).toISOString(),
    location: {
      buildingId: buildingId != null ? String(buildingId) : "",
      floorId: floorId != null ? String(floorId) : "",
      roomId: reportRow.room_id != null ? String(reportRow.room_id) : "",
      building: reportRow.loc_building_name,
      floor: reportRow.loc_floor_name,
      room: reportRow.loc_room_name,
      lat: "",
      lng: "",
    },
    before: buildUploadUrl(reportRow.before_photo_path, req),
    after: completion ? buildUploadUrl(completion.after_photo_path, req) : "",
    result: completion?.result_note || "",
    finished: completion ? new Date(completion.completed_at).toISOString() : "",
    completedBy: completion ? currentOrLatest?.officer_id || "" : "",
    staff,
    assignment,
    schedule: currentSchedule ? formatCampusSchedule(currentSchedule.scheduled_at) : "",
    past: pastOfficerIds || [],
    request: activeAssignment?.status === "accepted" ? activeAssignment.rejection_request || "" : "",
    rejectionReason: reportRow.rejection_reason || "",
    timeline: timeline || [],
    comments: comments || [],
    rating: rating
      ? {
          score: Number(rating.score),
          note: rating.review,
          time: new Date(rating.created_at).toISOString(),
        }
      : undefined,
  };
}
