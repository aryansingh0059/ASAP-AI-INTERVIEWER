import React, { useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom';
import Input from '../../components/Inputs/Input';
import { validateEmail } from '../../utils/helper';
import axiosInstance from '../../utils/axiosInstance';
import { API_PATHS } from '../../utils/apiPaths';
import { UserContext } from '../../context/userContext';

const Login = ({setCurrentPage}) => {

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);

  const {updateUser} = useContext(UserContext);
  const navigate = useNavigate();
  
  // Handle Login Form Submit
  const handleLogin = async (e) => {
    e.preventDefault();

    if(!validateEmail(email)){
      setError("Please enter a valid email address.");
      return;
    }

    if(!password){
      setError("Please enter the password");
      return;
    }

    setError("");

    // Login API Call
    try{
      const response = await axiosInstance.post(API_PATHS.AUTH.LOGIN, {
        email,
        password,
      });

      const { token } = response.data;

      if(token){
        localStorage.setItem("token", token);
        updateUser(response.data);
        navigate("/dashboard");
      }

    } catch (error){
      if(error.response && error.response.data.message){
        setError(error.response.data.message);
      } 
      else{
        setError("Something went wrong. Please try again.");
      }
    }
  };

  return (
    <div className='w-full p-6 sm:p-8 flex flex-col justify-center bg-[#FDFCF9]'>
      <h3 className='text-lg font-bold text-[#1C1C1C] font-editorial'>Welcome Back</h3>
      <p className='text-xs text-[#5E5C58] mt-1 mb-6'>
        Please enter your details to log in
      </p>

      <form onSubmit={handleLogin}>
        <Input
          value = {email}
          onChange = {({target}) => setEmail(target.value)}
          label = "Email Address"
          placeholder = "john@example.com"
          type = "email"
        />

        <Input
          value = {password}
          onChange = {({target}) => setPassword(target.value)}
          label = "Password"
          placeholder = "Min 8 Characters"
          type = "password"
        />

        {error && (
          <p role='alert' className='text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs font-medium mb-3'>
            {error}
          </p>
        )}

        <button type='submit' className='btn-primary'>LOGIN</button>
        <p className='text-[13px] text-[#363636] mt-3'>Don&apos;t have an account?{" "}
          <button
            type="button"
            className='font-semibold text-[#1C1C1C] underline cursor-pointer'
            onClick={() => {
              setCurrentPage("signup");
            }}
          >
            SignUp
          </button>
        </p>
      </form>
    </div>
  )
};

export default Login
