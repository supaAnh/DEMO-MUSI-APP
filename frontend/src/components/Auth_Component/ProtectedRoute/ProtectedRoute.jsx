import React from 'react';
import { Navigate, Outlet, useOutletContext } from 'react-router-dom';

const ProtectedRoute = () => {
    const authResult = useOutletContext();

    if (!authResult?.user) return <Navigate to="/login" replace />;
    return <Outlet context={authResult} />;
};

export default ProtectedRoute;
