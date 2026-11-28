import React from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';

const AdminRoute = ({ children }) => {
    const authResult = useOutletContext();

    if (!authResult?.user) return <Navigate to="/login" replace />;
    if (authResult.adminAccess !== 'allowed') return <Navigate to="/" replace />;
    return children;
};

export default AdminRoute;
