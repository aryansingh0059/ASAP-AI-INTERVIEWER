import React, { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import toast from "react-hot-toast";
import {
  LuCamera,
  LuLoaderCircle,
  LuLogOut,
  LuMail,
  LuShieldCheck,
  LuTrash2,
  LuUser,
} from "react-icons/lu";
import AppShell from "../../components/layout/AppShell";
import ContentContainer from "../../components/ui/ContentContainer";
import PageHeader from "../../components/ui/PageHeader";
import { UserContext } from "../../context/userContext";
import uploadImage from "../../utils/uploadImage";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const AccountPage = () => {
  const { user, updateUser, clearUser } = useContext(UserContext);
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
  }, [user?.profileImageUrl]);

  const handleLogout = () => {
    clearUser();
    navigate("/");
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_MIME.has(String(file.type || "").toLowerCase())) {
      setPhotoError("Please select a valid JPG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setPhotoError("Image size must be 5 MB or smaller.");
      return;
    }

    setPhotoError("");
    setIsUpdatingPhoto(true);
    try {
      const uploadRes = await uploadImage(file);
      const imageUrl = uploadRes?.imageUrl;
      if (!imageUrl) {
        throw new Error("Image upload did not return a valid URL.");
      }

      const profileRes = await axiosInstance.patch(API_PATHS.AUTH.UPDATE_PROFILE, {
        profileImageUrl: imageUrl,
      });

      const updated = profileRes.data || {};
      updateUser({
        ...user,
        ...updated,
        profileImageUrl: updated.profileImageUrl ?? imageUrl,
      });
      toast.success("Profile photo updated.");
    } catch (error) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        "Could not update profile photo.";
      setPhotoError(msg);
      toast.error(msg);
    } finally {
      setIsUpdatingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!user?.profileImageUrl || isUpdatingPhoto) return;
    setPhotoError("");
    setIsUpdatingPhoto(true);
    try {
      const profileRes = await axiosInstance.patch(API_PATHS.AUTH.UPDATE_PROFILE, {
        profileImageUrl: "",
      });
      const updated = profileRes.data || {};
      updateUser({
        ...user,
        ...updated,
        profileImageUrl: "",
      });
      toast.success("Profile photo removed.");
    } catch (error) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        "Could not remove profile photo.";
      setPhotoError(msg);
      toast.error(msg);
    } finally {
      setIsUpdatingPhoto(false);
    }
  };

  return (
    <AppShell pageTitle="Account Profile">
      <ContentContainer narrow>
        <PageHeader
          breadcrumbs={[
            { label: "Overview", to: "/dashboard" },
            { label: "Account Profile" },
          ]}
          title="Account Profile"
          description="View and update your profile photo, session security status, and workspace shortcuts."
        />

        <div className="space-y-6">
          <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                {user?.profileImageUrl && !imgBroken ? (
                  <img
                    src={user.profileImageUrl}
                    alt={user.name || "Profile photo"}
                    onError={() => setImgBroken(true)}
                    className="w-16 h-16 rounded-2xl object-cover border border-[#D8D6D0] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-[#111111] text-[#FDFCF9] flex items-center justify-center text-xl font-bold shrink-0">
                    {(user?.name || "U").charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <h2 className="text-lg font-bold text-[#1C1C1C] truncate">
                    {user?.name || "Candidate"}
                  </h2>
                  <p className="text-xs text-[#5E5C58] flex items-center gap-1.5 truncate">
                    <LuMail className="text-[#5E5C58] shrink-0" aria-hidden="true" />
                    <span>{user?.email || "No email available"}</span>
                  </p>
                  {user?.createdAt && (
                    <p className="text-[11px] text-[#5E5C58]">
                      Member since {moment(user.createdAt).format("MMMM D, YYYY")}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Choose profile photo"
                />

                <button
                  type="button"
                  disabled={isUpdatingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-[#D8D6D0] bg-[#EBEAE6] hover:bg-[#DFDDD7] text-xs font-semibold text-[#1C1C1C] cursor-pointer disabled:opacity-55 transition-colors"
                >
                  {isUpdatingPhoto ? (
                    <LuLoaderCircle className="text-sm animate-spin" aria-hidden="true" />
                  ) : (
                    <LuCamera className="text-sm" aria-hidden="true" />
                  )}
                  <span>
                    {isUpdatingPhoto
                      ? "Saving..."
                      : user?.profileImageUrl
                      ? "Change Photo"
                      : "Upload Photo"}
                  </span>
                </button>

                {user?.profileImageUrl && (
                  <button
                    type="button"
                    disabled={isUpdatingPhoto}
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl border border-[#D8D6D0] bg-[#FDFCF9] hover:bg-[#EBEAE6] text-xs font-semibold text-[#5E5C58] hover:text-[#1C1C1C] cursor-pointer disabled:opacity-55 transition-colors"
                  >
                    <LuTrash2 className="text-sm" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-rose-300 bg-rose-50 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer shrink-0"
                >
                  <LuLogOut className="text-sm" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            {photoError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
              >
                {photoError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#1C1C1C] font-bold text-sm">
                <LuShieldCheck className="text-[#1C1C1C] text-base" aria-hidden="true" />
                <span>Authentication &amp; Privacy</span>
              </div>
              <p className="text-xs text-[#5E5C58] leading-relaxed">
                Your sessions, uploaded resumes, interview transcripts, and assessment reports are scoped strictly to your authenticated account using signed JWT tokens.
              </p>
            </div>

            <div className="neu-elevated border border-[#D8D6D0] rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#1C1C1C] font-bold text-sm">
                <LuUser className="text-[#1C1C1C] text-base" aria-hidden="true" />
                <span>Need Support or Account Changes?</span>
              </div>
              <p className="text-xs text-[#5E5C58] leading-relaxed">
                Questions about your account or feedback on practice reports? Reach out directly through our contact page.
              </p>
              <button
                type="button"
                onClick={() => navigate("/contact")}
                className="text-xs font-semibold text-[#1C1C1C] hover:underline cursor-pointer pt-1"
              >
                Open Help &amp; Contact →
              </button>
            </div>
          </div>
        </div>
      </ContentContainer>
    </AppShell>
  );
};

export default AccountPage;
