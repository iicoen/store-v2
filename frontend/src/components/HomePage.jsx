import React from "react";
import { Link } from "react-router-dom";
import SiteHeader from "./SiteHeader";
import { useStore } from "../storeContext";
import picture from "../assets/background1.jpg";

const HomePage = () => (
  <>
    <SiteHeader>
      <Link className="link" to="/login">כניסה</Link>
    </SiteHeader>
    <main className="home">
      <div className="home-text">
        <h1>ברוכים הבאים ל{useStore().store_name}</h1>
        <Link className="btn btn-main" to="/login">התחילו לקנות</Link>
      </div>
      <img className="home-picture" src={picture} alt="" />
    </main>
  </>
);

export default HomePage;
