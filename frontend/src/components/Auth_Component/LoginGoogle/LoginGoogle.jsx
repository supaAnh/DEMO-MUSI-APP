import React from 'react';
import styles from './LoginGoogle.module.css';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import ButtonAuth from '../../UI/ButtonAuth/ButtonAuth';
import logo from '../../../assets/logo/google.png';
import { handleGoogleSuccess } from './handleLoginGoogle';
import { useNavigate } from 'react-router-dom';

const CustomGoogleBtn = () => {
    const navigate = useNavigate();

    const login = useGoogleLogin({
        onSuccess: (tokenResponse) => handleGoogleSuccess(tokenResponse, navigate),
    });

    return (
        <ButtonAuth 
            variant="google" 
            className={styles['google-btn']} 
            icon={<img src={logo} alt="Google" style={{ width: '24px', height: '24px' }} />}
            onClick={() => login()}
        >
            Tiếp tục với Google
        </ButtonAuth>
    );
};

const LoginGoogle = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

    return (
        <GoogleOAuthProvider clientId={clientId}>
            <CustomGoogleBtn />
        </GoogleOAuthProvider>
    );
};

export default LoginGoogle;
