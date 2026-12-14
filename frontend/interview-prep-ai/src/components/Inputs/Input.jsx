import React, { useId, useState } from "react";
import { FaRegEye, FaRegEyeSlash } from "react-icons/fa6";

const Input = ({ value, onChange, label, placeholder, type = "text", min, required }) => {
  const [showPassword, setShowPassword] = useState(false);
  const inputId = useId();

  return (
    <div>
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-semibold text-[#363636]">
          {label}
        </label>
      )}

      <div className="input-box">
        <input
          id={inputId}
          type={type === "password" ? (showPassword ? "text" : "password") : type}
          placeholder={placeholder}
          min={min}
          required={required}
          className="w-full bg-transparent outline-none text-[#1C1C1C] placeholder:text-[#73716D]"
          value={value}
          onChange={(e) => onChange(e)}
        />

        {type === "password" && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="text-[#73716D] hover:text-[#1C1C1C] cursor-pointer p-1 rounded-md shrink-0"
          >
            {showPassword ? (
              <FaRegEye size={18} aria-hidden="true" />
            ) : (
              <FaRegEyeSlash size={18} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default Input;
