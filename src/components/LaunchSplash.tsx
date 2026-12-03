"use client";

import React from "react";

/**
 * The launch splash: Lamp's mark, name and verse on paper. It is the first
 * thing painted while the app checks who is signed in, and the iPhone and iPad
 * startup images in public/splash/ are screenshots of this same screen
 * (scripts/build-splash-images.mjs), so opening Lamp from the Home Screen goes
 * from the system splash to the app without a jump.
 */
export default function LaunchSplash() {
  return (
    <div
      className="fixed inset-0 flex flex-col items-center bg-[#FAF7F2] dark:bg-[#141210] px-8 pt-[env(safe-area-inset-top)] pb-[calc(2.5rem+env(safe-area-inset-bottom))] select-none"
      role="status"
      aria-label="Opening Lamp"
    >
      <div className="flex-1 flex flex-col items-center justify-center -mt-[6vh]">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 128 104"
          fill="none"
          aria-hidden="true"
          className="w-[104px] h-[84px] text-[#1C1917] dark:text-[#F5F0E8]"
        >
          <path
            className="lamp-splash-flame fill-[#A67628] dark:fill-[#E5B863]"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M62.6 8.5C65.6 15.2 78.2 26.6 79.3 40.4C80.3 52.6 73.4 61.7 64 66C54.6 61.7 47.6 52.3 49.1 40.1C50.4 29.6 60.3 20.8 62.6 8.5ZM64 36C60 42.8 56.9 48.2 57.8 54.5C58.6 59.6 61.8 63.1 64 65.1C66.2 63.1 69.4 59.6 70.2 54.5C71.1 48.2 68 42.8 64 36Z"
          />
          <path
            d="M49.2 40.2C41.8 37.6 33.8 36.7 26.6 37.2L11 67.2C27.8 67.4 45.5 73.1 64 86.5C82.5 73.1 100.2 67.4 117 67.2L101.4 37.2C94.2 36.7 86.2 37.6 78.8 40.2L80.4 43.6C86.2 42.3 92.1 42.2 97.5 43.1L108 62.5C93 63.7 77.4 68.7 64 79.7C50.6 68.7 35 63.7 20 62.5L30.5 43.1C35.9 42.2 41.8 42.3 47.6 43.6L49.2 40.2Z"
            fill="currentColor"
          />
          <path
            d="M12.5 72.9C30 72.9 47.8 78.6 60.8 90.6C62.6 92.3 65.4 92.3 67.2 90.6C80.2 78.6 98 72.9 115.5 72.9L119.6 80.9C101.4 80.9 83.8 85.9 71.3 96.1C67 99.6 61 99.6 56.7 96.1C44.2 85.9 26.6 80.9 8.4 80.9L12.5 72.9Z"
            fill="currentColor"
          />
        </svg>
        <p className="font-serif text-[44px] leading-none font-semibold tracking-tight text-[#1C1917] dark:text-[#F5F0E8] mt-5">
          Lamp
        </p>
      </div>
      <p className="font-serif italic text-[15px] leading-snug text-center text-[#6B635B] dark:text-[#A39A90] max-w-[30ch]">
        Your word is a lamp to my feet and a light to my path.
        <span className="block not-italic font-sans text-[11px] font-semibold tracking-wide text-[#9A6B24] dark:text-[#DFB164] mt-2">
          Psalm 119:105
        </span>
      </p>
    </div>
  );
}
