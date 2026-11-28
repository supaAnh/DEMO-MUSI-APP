import React, { useState } from "react";
import styles from "./RegisterDefault.module.css";
import {MoveRight, User, Mail, Lock, Eye, EyeOff} from "lucide-react";

import ErrorMessage from "../../UI/ErrorMessage/ErrorMessage";
import InputFromKeyboard from "../../UI/InputFromKeyboard/InputFromKeyboard";
import ButtonAuth from "../../UI/ButtonAuth/ButtonAuth";
import OTP from "../../UI/OTPVerification/OTP";

import { checkAndSendOTP, localRegister } from "./handleRegisterDefault";
import { isValidEmail, isValidPassword, isValidUsername } from '../../../utils/inputValidation';

const RegisterDefault = () => {
    const [step, setStep] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    
    const [formData, setFormData] = useState({
        email: '',
        username: '',
        password: '',
        confirmPassword: ''
    });

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage('');

        const email = formData.email.trim();
        const username = formData.username.trim();
        if (!isValidEmail(email) || !isValidUsername(username)) {
            setErrorMessage('Vui lòng nhập email hợp lệ và username dài 2–50 ký tự (chữ, số, dấu ., _ hoặc -).');
            return;
        }
        if (!isValidPassword(formData.password) || formData.password !== formData.confirmPassword) {
            setErrorMessage('Mật khẩu cần có từ 8 đến 128 ký tự và hai ô mật khẩu phải khớp nhau.');
            return;
        }

        try {
            setIsLoading(true);

            // Kiểm tra username, email đã tồn tại hay chưa
            console.log('Check user (step 1)');
            await checkAndSendOTP(email, username);

            // tiếp tục step 2 gửi OTP
            setStep(2);

        } catch (error) {
            console.error(error);
            setErrorMessage(error.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleOtpSubmit = async (otpCode) => {
        setIsLoading(true);
        setErrorMessage("");

        try {
            const response = await localRegister(formData.email, formData.username, formData.password, otpCode);
            console.log('status: ', response.data);

        } catch (error) {
            console.error(error);
            setErrorMessage(error.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className={styles['container']}>
            
            {/* REGISTER FORM */}
            {step === 1 && (
                <form onSubmit={handleSubmit}>
                    
                    <div className={styles['input-container']}>
                        {/* Email */}
                        <div className={styles['input-wrapper']}>
                            <Mail className={styles['icon-user']} size={18} />
                            <InputFromKeyboard 
                                name="email"
                                type="email"
                                maxLength={254}
                                className={styles['input-field']} 
                                floatingLabel
                                placeholder='Nhập email của bạn'
                                value={formData.email}
                                onChange={handleChange}
                                disabled={isLoading}
                                required
                            />
                        </div>

                        {/* Username */}
                        <div className={styles['input-wrapper']}>
                            <User className={styles['icon-user']} size={18} />
                            <InputFromKeyboard 
                                name="username"
                                type="text" 
                                maxLength={50}
                                pattern="[A-Za-z0-9._-]{2,50}"
                                className={styles['input-field']} 
                                floatingLabel
                                placeholder='Nhập tên người dùng của bạn'
                                value={formData.username}
                                onChange={handleChange}
                                disabled={isLoading}
                                required
                            />
                        </div>

                        {/* Password */}
                        <div className={styles['input-wrapper']}>
                            <Lock className={styles['icon-user']} size={16} />
                            <InputFromKeyboard 
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                maxLength={128}
                                minLength={8}
                                className={styles['input-field']} 
                                floatingLabel
                                placeholder='Nhập mật khẩu của bạn' 
                                value={formData.password}
                                onChange={handleChange}
                                disabled={isLoading}
                                required
                            >
                                <button type="button" className={styles.passwordToggle} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </InputFromKeyboard>
                        </div>

                        {/* Confirm Password */}
                        <div className={styles['input-wrapper']}>
                            <Lock className={styles['icon-user']} size={16} />
                            <InputFromKeyboard 
                                name="confirmPassword"
                                type={showConfirmPassword ? 'text' : 'password'}
                                maxLength={128}
                                minLength={8}
                                className={styles['input-field']} 
                                floatingLabel
                                placeholder='Nhập lại mật khẩu của bạn' 
                                value={formData.confirmPassword}
                                onChange={handleChange}
                                disabled={isLoading} 
                                required
                            >
                                <button type="button" className={styles.passwordToggle} aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword(value => !value)}>
                                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </InputFromKeyboard>
                        </div>

                        <ErrorMessage message={errorMessage} />
                    </div>

                    

                    {/* Button next step */}
                    <ButtonAuth 
                        className={styles['submit-btn']} 
                        variant="primary" 
                        type="submit" 
                        disabled={isLoading}
                        iconRight={isLoading ? null : <MoveRight size={18} />}
                    >
                        {isLoading ? 'Đang xử lý...' : 'Tiếp tục'}
                    </ButtonAuth>
                </form>
            )}

            {/* OTP FORM */}
            {step === 2 && (
                <div >
                    <OTP 
                    email={formData.email}
                    message={errorMessage}
                    onSubmitOtp={handleOtpSubmit}
                    onBack={() => setStep(1)}
                    />
                </div>
            )}

        </div>
    );
};

export default RegisterDefault;
