import React from "react";

const ContentContainer = ({ children, className = "", narrow = false }) => {
  return (
    <div
      className={`w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 ${
        narrow ? "max-w-5xl" : "max-w-7xl"
      } ${className}`}
    >
      {children}
    </div>
  );
};

export default ContentContainer;
