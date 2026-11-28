import styles from './Auth.module.css';
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { verifyToken } from './handleAuth'; 

import RegisterDefault from '../../components/Auth_Component/RegisterDefault/RegisterDefault';
import LoginDefault from '../../components/Auth_Component/LoginDefault/LoginDefault';
import LoginGoogle from '../../components/Auth_Component/LoginGoogle/LoginGoogle';
import LoginFacebook from '../../components/Auth_Component/LoginFacebook/LoginFacebook';
import ForgotPassword from '../../components/Auth_Component/ForgotPassword/FogotPassword';
import logoImg from '../../assets/logo/logo-MUSI.svg';


const Auth = () => {
    const navigate = useNavigate();
    const authCheckStartedRef = useRef(false);

    useEffect(() => {
        if (authCheckStartedRef.current) return;
        authCheckStartedRef.current = true;
        verifyToken()
            .then(data => {
                console.log('------CheckAuth: thành công user: ', data.user);
                void import('../Home/Home').catch(() => {});
                navigate('/', { replace: true });
            })
            .catch(error => console.log("Lỗi xác thực:", error.message));
    }, [navigate]);

    
    // Biến state quản lý hiển thị: true = Đăng nhập, false = Đăng ký
    const [isLogin, setIsLogin] = useState(true);
    const [isForgotPassword, setIsForgotPassword] = useState(false);
    

    return (
        <main className={`${styles['auth-container']} ${isLogin ? styles.loginPage : styles.registerPage}`}>
            <div className={styles.authBrand}>
                <img src={logoImg} alt="MUSI" className={styles['logo-img']}/>
            </div>

            <section className={styles.authPanel}>
                <header className={styles.authHeading}>
                    {!isLogin || isForgotPassword ? (
                        <span className={styles.authEyebrow}>
                            {isForgotPassword ? 'KHÔI PHỤC TÀI KHOẢN' : 'THAM GIA MUSI'}
                        </span>
                    ) : null}
                    <h1>{isForgotPassword ? 'Quên mật khẩu' : isLogin ? 'Chào mừng trở lại' : 'Tạo tài khoản'}</h1>
                    <p>{isForgotPassword ? 'Lấy lại quyền truy cập bằng email của bạn.' : isLogin ? 'Đăng nhập để tiếp tục nghe nhạc cùng MUSI.' : 'Tạo tài khoản để lưu và chia sẻ âm nhạc của bạn.'}</p>
                </header>

                {isForgotPassword ? (
                    <div className={styles['ForgotPassword-input']}>
                        <ForgotPassword onBack={() => setIsForgotPassword(false)} />
                    </div>
                ) : isLogin ? (
                // ------------------ GIAO DIỆN ĐĂNG NHẬP ------------------
                <>
                    <div className={styles['LoginDefault-input']}>
                        <LoginDefault onForgotPassword={() => setIsForgotPassword(true)} />
                    </div>

                    <div className={styles['or-text']}>
                        <p>hoặc tiếp tục với</p>
                    </div>

                    <div className={styles['LoginGoogle-input']}>
                        <LoginGoogle/>
                    </div>

                    <div className={styles['LoginFacebook-input']}>
                        <LoginFacebook />
                    </div>

                    <div className={styles['signup-text-container']}>
                        <p className={styles['signup-text']}>
                            Chưa có tài khoản?
                            <button type="button"
                                className={styles['signup-link']} 
                                onClick={() => setIsLogin(false)}
                            >
                                Đăng ký
                            </button>
                        </p>
                    </div>
                </>
            ) : (
                // ------------------ GIAO DIỆN ĐĂNG KÝ ------------------
                <>
                    <RegisterDefault />

                    <div className={styles['signup-text-container']}>
                        <p className={styles['signup-text']}>
                            Đã có tài khoản?
                            <button type="button"
                                className={styles['signup-link']} 
                                onClick={() => setIsLogin(true)}
                            >
                                Đăng nhập
                            </button>
                        </p>
                    </div>
                </>
            )}
            </section>
        </main>
    );
};

export default Auth;
