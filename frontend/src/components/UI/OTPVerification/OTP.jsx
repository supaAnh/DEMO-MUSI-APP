import React, { useState, useRef } from "react";
import styles from './OTP.module.css';
import ErrorMessage from "../ErrorMessage/ErrorMessage";
import { MoveLeft } from 'lucide-react';

const OTP = ({ email, message, onSubmitOtp, onBack }) => {
    const [otp, setOtp] = useState(new Array(6).fill(""));
    const inputRefs = useRef([]);

    // Bắn dữ liệu lên cha
    const processSubmit = async (otpCode) => {
        if (otpCode.length === 6) {
            await onSubmitOtp(otpCode); 
        }
    };

    // Xử lý sự kiện Paste mã OTP
    const handlePaste = (e) => {
        e.preventDefault();
        
        const pastedData = e.clipboardData.getData("text").trim(); 

        if (!/^\d{1,6}$/.test(pastedData)) return;

        const pastedCode = pastedData.slice(0, 6).split("");
        
        const newOtp = [...otp];
        pastedCode.forEach((char, index) => {
            newOtp[index] = char;
        });

        setOtp(newOtp);

        const nextFocusIndex = pastedCode.length < 6 ? pastedCode.length : 5;
        inputRefs.current[nextFocusIndex].focus();

        if (pastedCode.length === 6) {
            inputRefs.current[5].blur(); // Tắt bàn phím
            processSubmit(newOtp.join(""));
        }
    };

    const handleChange = (e, index) => {
        const value = e.target.value;
        if (!/^\d*$/.test(value)) return;

        const newOtp = [...otp];
        newOtp[index] = value.substring(value.length - 1); 
        setOtp(newOtp);

        // Nhảy sang ô tiếp theo
        if (value !== "" && index < 5) {
            inputRefs.current[index + 1].focus();
        }

        const isComplete = newOtp.every((digit) => digit !== "");
        if (isComplete) {
            inputRefs.current[index].blur(); 
            
            processSubmit(newOtp.join(""));
        }
    };

    const handleKeyDown = (e, index) => {
        if (e.key === "Backspace" && otp[index] === "" && index > 0) {
            inputRefs.current[index - 1].focus();
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        processSubmit(otp.join(""));
    };

    return (
        <div className={styles['container']}>
            <form className={styles['otp-Form']} onSubmit={handleSubmit}>
            
                <span className={styles['mainHeading']}>Xác nhận mã OTP</span>
                <p className={styles['otpSubheading']}>Chúng tôi đã gửi mã OTP bao gồm 6 chữ số đến <b>{email}</b> của bạn</p>
                
                <div className={styles['inputContainer']}>
                    {otp.map((data, index) => (
                        <input
                            key={index}
                            type="text"
                            maxLength="1"
                            required
                            className={styles['otp-input']}
                            value={data}
                            ref={(el) => (inputRefs.current[index] = el)}
                            onChange={(e) => handleChange(e, index)}
                            onKeyDown={(e) => handleKeyDown(e, index)}
                            onFocus={(e) => e.target.select()} 
                            onPaste={handlePaste}
                        />
                    ))}
                </div>
                
                <ErrorMessage message={message}/>

                {/* Nhóm nút bấm nằm ngang */}
                <div className={styles['actionGroup']}>
                    <button className={styles['verifyButton']} type="submit">
                        Xác thực
                    </button>

                    <button className={styles['backButton']} type="button" onClick={onBack}>
                        <MoveLeft size={30} />
                    </button>
                </div>
                
                <p className={styles['resendNote']}>
                    Chưa nhận được mã? <button className={styles['resendBtn']} type="button">Gửi lại mã</button>
                </p>
                
            </form>
        </div>
    );
};

export default OTP;
