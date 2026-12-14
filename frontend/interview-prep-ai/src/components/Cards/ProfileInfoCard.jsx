import React, { useContext, useEffect, useState } from "react";
import { UserContext } from "../../context/userContext";
import { useNavigate } from "react-router-dom";
import { LuLogOut, LuUser } from "react-icons/lu";

const ProfileInfoCard = () => {
  const { user, clearUser } = useContext(UserContext);
  const navigate = useNavigate();
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
  }, [user?.profileImageUrl]);

  const handleLogout = () => {
    clearUser();
    navigate("/");
  };

  if (!user) return null;

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => navigate("/dashboard")}
        className="flex items-center gap-2.5 text-left cursor-pointer group"
        title="Go to Workspace"
      >
        <div className="relative shrink-0">
          {user.profileImageUrl && !imgBroken ? (
            <img
              src={user.profileImageUrl}
              alt={user.name || "User profile"}
              onError={() => setImgBroken(true)}
              className="w-9 h-9 rounded-full object-cover border border-[#D8D6D0] group-hover:border-[#1C1C1C] transition-colors"
            />
          ) : (
            <div className="w-9 h-9 rounded-full neu-inset border border-[#D8D6D0] group-hover:border-[#1C1C1C] transition-colors flex items-center justify-center">
              <LuUser className="text-[#363636] text-sm" aria-hidden="true" />
            </div>
          )}
        </div>
        <span className="text-xs text-[#1C1C1C] font-bold leading-tight max-w-[110px] truncate">
          {user.name || "User"}
        </span>
      </button>

      <button
        type="button"
        className="text-xs text-[#363636] font-semibold cursor-pointer hover:text-rose-700 transition-colors flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8D6D0] neu-raised"
        onClick={handleLogout}
      >
        <LuLogOut className="text-xs" aria-hidden="true" />
        <span>Logout</span>
      </button>
    </div>
  );
};

export default ProfileInfoCard;
