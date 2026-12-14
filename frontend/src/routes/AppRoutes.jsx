import { Routes, Route, Navigate, useLocation, useParams } from "react-router";
import { useAuth } from "../contexts/AuthContext";
import { menus, rolePath } from "./menus";
import ProtectedRoute from "./ProtectedRoute";
import AdminDashboard from "../pages/admin/Dashboard";
import AdminReports from "../pages/admin/Reports";
import AdminHistory from "../pages/admin/History";
import AdminReviews from "../pages/admin/Reviews";
import AdminCategories from "../pages/admin/Categories";
import AdminLocations from "../pages/admin/Locations";
import AdminUsers from "../pages/admin/Users";
import PetugasDashboard from "../pages/petugas/Dashboard";
import PetugasAssignments from "../pages/petugas/Assignments";
import PetugasHistory from "../pages/petugas/History";
import PetugasReviews from "../pages/petugas/Reviews";
import PelaporDashboard from "../pages/pelapor/Dashboard";
import PelaporCreateReport from "../pages/pelapor/CreateReport";
import PelaporHistory from "../pages/pelapor/History";
import AuthLayout from "../layouts/AuthLayout";
import DashboardLayout from "../layouts/DashboardLayout";
import Login from "../pages/auth/Login";
import Register from "../pages/auth/Register";
import Landing from "../pages/public/Landing";
import ReportDetail from "../pages/shared/ReportDetail";
import EditReport from "../pages/shared/EditReport";
import Profile from "../pages/shared/Profile";
import Notifications from "../pages/shared/Notifications";
import Forbidden from "../pages/shared/Forbidden";
import NotFound from "../pages/shared/NotFound";

const pages = {
  Admin: {
    "": AdminDashboard,
    "reports": AdminReports,
    "history": AdminHistory,
    "reviews": AdminReviews,
    "categories": AdminCategories,
    "locations": AdminLocations,
    "users": AdminUsers,
  },
  Petugas: {
    "": PetugasDashboard,
    "assignments": PetugasAssignments,
    "history": PetugasHistory,
    "reviews": PetugasReviews,
  },
  Pelapor: {
    "": PelaporDashboard,
    "new": PelaporCreateReport,
    "history": PelaporHistory,
  },
};

function ReportRedirect({ edit = false }) {
  const { id } = useParams();
  return <Navigate to={`/app/${edit ? "edit" : "report"}/${id}`} replace />;
}

function LegacyMenu() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const page = pathname.split("/")[2] || "";
  return <Navigate to={Object.hasOwn(menus[user.role], page) ? rolePath(user.role, page) : "/403"} replace />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/app">
            <Route index element={<LegacyMenu />} />
            <Route path="report/:id" element={<ReportDetail />} />
            <Route path="edit/:id" element={<EditReport />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<Profile />} />
          </Route>
          {Object.entries(pages).map(([role, entries]) => (
            <Route key={role} element={<ProtectedRoute role={role} />}>
              {Object.entries(entries).map(([page, Page]) => (
                <Route key={page} path={rolePath(role, page)} element={<Page />} />
              ))}
            </Route>
          ))}
        </Route>
        <Route path="/app/:page" element={<LegacyMenu />} />
        <Route path="/reports/:id" element={<ReportRedirect />} />
        <Route path="/notifications" element={<Navigate to="/app/notifications" replace />} />
        <Route path="/profile" element={<Navigate to="/app/profile" replace />} />
      </Route>
      <Route element={<ProtectedRoute role="Pelapor" />}>
        <Route path="/pelapor/reports/:id/edit" element={<ReportRedirect edit />} />
      </Route>
      <Route path="/403" element={<Forbidden />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
