import React, { useEffect } from 'react';
import styles from './LoginFacebook.module.css'
import ButtonAuth from '../../UI/ButtonAuth/ButtonAuth';
import logo from '../../../assets/logo/facebook.png';
import { handleFacebookLogin, preloadFacebookSdk } from './LoginFacebook-Handle';
import { useNavigate } from 'react-router-dom';

const LoginFacebook = () => {
    const navigate = useNavigate();

    useEffect(() => {
        preloadFacebookSdk().catch(() => {});
    }, []);
    
    return(
        <ButtonAuth 
            className={styles['facebook-btn']}
            variant="facebook" 
            icon={<img src={logo} alt="Facebook" className={styles['logo-img']} />}
            onClick={() => handleFacebookLogin(navigate)}
        >
            Tiếp tục với Facebook
        </ButtonAuth>
    );
};


export default LoginFacebook;
