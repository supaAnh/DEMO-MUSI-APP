import React, { useState } from 'react';
import styles from './LoginDefault.module.css';
import { useNavigate } from 'react-router-dom';

import ButtonAuth from '../../UI/ButtonAuth/ButtonAuth';
import InputFromKeyboard from '../../UI/InputFromKeyboard/InputFromKeyboard';
import { User, Lock, MoveRight, Eye, EyeOff } from 'lucide-react';
import ErrorMessage from '../../UI/ErrorMessage/ErrorMessage';

import { loginLocal } from './handleLoginDefault';
import { isValidEmail } from '../../../utils/inputValidation';

const LoginDefault = ({ onForgotPassword }) => {
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [errorMessage, setErrorMessage] = useState(''); 

    const [isLoading, setIsLoading] = useState(false);

    const navigate = useNavigate();
    

    const handleSubmit = async (e) => {
        e.preventDefault();

        setErrorMessage('');

        // Kiểm tra mật khẩu trống
        if (!password || !identifier.trim()) {
            setErrorMessage('Tài khoản và mật khẩu không được để trống.');
            return;
        }
        if (password.length > 128 || identifier.length > 254) {
            setErrorMessage('Tài khoản hoặc mật khẩu vượt quá độ dài cho phép.');
            return;
        }

        // Kiểm tra ký tự đặc biệt của Username
        if (identifier.includes('@')) {
            if (!isValidEmail(identifier)) {
                setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.');
                return;
            }
        } else {
            const hasInvalidChars = !/^[a-zA-Z0-9._-]{2,50}$/.test(identifier);
            if (hasInvalidChars) {
                setErrorMessage('Email hoặc tên người dùng không được chứa ký tự đặc biệt (ngoại trừ dấu . _ -)');
                return;
            }
        }

        try {
            console.log("Đang gửi yêu cầu đăng nhập.");
            setIsLoading(true);

            // API
            const data = await loginLocal(identifier, password); 

            console.log('Đăng nhập thành công: ', data.user);
            void import('../../../pages/Home/Home').catch(() => {});
            navigate('/', { replace: true });

        } catch (error) {
            console.error(error);
            setErrorMessage(error.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <form className={styles.container} onSubmit={handleSubmit}>            
            <div className={styles['input-container']}>
                
                <div className={styles['input-wrapper']}>
                    <User className={styles['icon-user']} size={18} />
                    <InputFromKeyboard 
                        type="text" 
                        maxLength={254}
                        className={styles['input-field']} 
                        floatingLabel
                        placeholder='Email hoặc tên người dùng'
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        disabled={isLoading}
                    />
                </div>

                <div className={styles['input-wrapper']}>
                    <Lock className={styles['icon-user']} size={16} />
                    <InputFromKeyboard 
                        type={showPassword ? 'text' : 'password'}
                        maxLength={128}
                        className={styles['input-field']} 
                        floatingLabel
                        placeholder='Mật khẩu'
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={isLoading}
                    >
                        <button type="button" className={styles.passwordToggle} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </InputFromKeyboard>
                </div>

                <div className={styles.forgotPasswordRow}>
                    <button type="button" className={styles.forgotPasswordLink} onClick={onForgotPassword}>Quên mật khẩu?</button>
                </div>

                <ErrorMessage message={errorMessage} />

            </div>

            
            
            <ButtonAuth 
                className={styles['submit-btn']} 
                variant="primary" 
                type="submit" 
                disabled={isLoading}
                iconRight={isLoading ? null : <MoveRight size={18} />}
            >
                {isLoading ? 'Đang xử lý...' : 'Đăng nhập'}
            </ButtonAuth>
        </form>
    );
};

export default LoginDefault;
