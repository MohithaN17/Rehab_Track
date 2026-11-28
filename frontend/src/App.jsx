import React, { useState } from "react";
import { getSavedUser, clearSession } from "./api";
import LandingAndLogin from "./components/LandingAndLogin";
import DoctorPortal from "./components/DoctorPortal";
import PatientPortal from "./components/PatientPortal";

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());

  const handleLogout = () => {
    clearSession();
    setUser(null);
  };

  if (!user) {
    return <LandingAndLogin onLoginSuccess={(u) => setUser(u)} />;
  }

  if (user.role === "doctor") {
    return <DoctorPortal user={user} onLogout={handleLogout} />;
  }

  return <PatientPortal user={user} onLogout={handleLogout} />;
}