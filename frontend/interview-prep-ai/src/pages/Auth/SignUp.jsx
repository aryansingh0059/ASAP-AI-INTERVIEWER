import React, { useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom';
import Input from '../../components/Inputs/Input';
import ProfilePhotoSelector from '../../components/Inputs/ProfilePhotoSelector';
import { validateEmail } from '../../utils/helper';
import { UserContext } from '../../context/userContext';
import axiosInstance from '../../utils/axiosInstance';
import { API_PATHS } from '../../utils/apiPaths';
import uploadImage from '../../utils/uploadImage';


const SignUp = ({setCurrentPage}) => {

  const [profilePic, setProfilePic] = useState(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { updateUser } = useContext(UserContext);

  const navigate = useNavigate();

  // Handle SignUp Form Submit
  const handleSignUp = async (e) => {
    e.preventDefault();

    let profileImageUrl = "";

    if(!fullName){
      setError("Please enter full name.");
      return;
    }

    if(!validateEmail(email)){
      setError("Please enter a valid email address.");
      return;
    }

    if(!password){
      setError("Please enter the password");
      return;
    }

    setError("");
    setIsSubmitting(true);

    // SignUp API Call
    try{
      // Upload image if present
      if(profilePic){
        const imgUploadRes = await uploadImage(profilePic);
        profileImageUrl = imgUploadRes.imageUrl || "";
      }

      const response = await axiosInstance.post(API_PATHS.AUTH.REGISTER, {
        name: fullName,
        email,
        password,
        profileImageUrl,
      });

      const { token } = response.data;

      if(token) {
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
    } finally {
      setIsSubmitting(false);
    }

  };

  return <div className='w-full p-6 sm:p-8 flex flex-col justify-center bg-[#FDFCF9]'>
    <h3 className='text-lg font-bold text-[#1C1C1C] font-editorial'>Create an Account</h3>
    <p className='text-xs text-[#5E5C58] mt-1 mb-6'>
      Join us today by entering your details below.
    </p>

    <form onSubmit={handleSignUp}>

      <ProfilePhotoSelector image={profilePic} setImage={setProfilePic} />

      <div className='grid grid-cols-1 gap-2'>
        <Input
          value={fullName}
          onChange={({target}) => setFullName(target.value)}
          label="Full Name"
          placeholder="John"
          type="text"
        />

        <Input
          value={email}
          onChange={({target}) => setEmail(target.value)}
          label="Email Address"
          placeholder="john@example.com"
          type="email"
        />

        <Input
          value={password}
          onChange={({target}) => setPassword(target.value)}
          label="Password"
          placeholder="Min 8 Characters"
          type="password"
        />
      </div>

      {error && (
        <p role='alert' className='text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs font-medium mb-3'>
          {error}
        </p>
      )}
      <button type='submit' disabled={isSubmitting} className='btn-primary disabled:opacity-55'>
        {isSubmitting ? "CREATING ACCOUNT..." : "SIGN UP"}
      </button>
      <p className='text-[13px] text-[#363636] mt-3'>
        Already have an account?{" "}
        <button
          type="button"
          className='font-semibold text-[#1C1C1C] underline cursor-pointer'
          onClick={() => {
            setCurrentPage("login");
          }}
        >
          Login
        </button>
      </p>
    </form>
  </div>
};

export default SignUp
