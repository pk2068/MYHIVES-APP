--
-- PostgreSQL database dump
--

\restrict MSkbgiqFpHhDvh9lSiauHvchPtNF1pFfLbK81k8c9kYArsKudl7tu4BRm7f4Kol

-- Dumped from database version 14.20
-- Dumped by pg_dump version 14.20

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS user_roles_role_id_fkey;
ALTER TABLE IF EXISTS ONLY public.major_inspections DROP CONSTRAINT IF EXISTS major_inspections_location_id_fkey;
ALTER TABLE IF EXISTS ONLY public.locations DROP CONSTRAINT IF EXISTS locations_user_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hives DROP CONSTRAINT IF EXISTS hives_location_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_varroa_treatment_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_queen_status_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_queen_cell_status_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_major_inspection_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_hive_id_fkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_colony_health_status_id_fkey;
ALTER TABLE IF EXISTS ONLY public.varroa_treatments DROP CONSTRAINT IF EXISTS varroa_treatments_pkey;
ALTER TABLE IF EXISTS ONLY public.users DROP CONSTRAINT IF EXISTS users_pkey;
ALTER TABLE IF EXISTS ONLY public.user_roles DROP CONSTRAINT IF EXISTS user_roles_pkey;
ALTER TABLE IF EXISTS ONLY public.roles DROP CONSTRAINT IF EXISTS roles_role_name_key;
ALTER TABLE IF EXISTS ONLY public.roles DROP CONSTRAINT IF EXISTS roles_pkey;
ALTER TABLE IF EXISTS ONLY public.queen_statuses DROP CONSTRAINT IF EXISTS queen_statuses_pkey;
ALTER TABLE IF EXISTS ONLY public.queen_cell_statuses DROP CONSTRAINT IF EXISTS queen_cell_statuses_pkey;
ALTER TABLE IF EXISTS ONLY public.major_inspections DROP CONSTRAINT IF EXISTS major_inspections_pkey;
ALTER TABLE IF EXISTS ONLY public.locations DROP CONSTRAINT IF EXISTS locations_pkey;
ALTER TABLE IF EXISTS ONLY public.hives DROP CONSTRAINT IF EXISTS hives_pkey;
ALTER TABLE IF EXISTS ONLY public.hive_inspections DROP CONSTRAINT IF EXISTS hive_inspections_pkey;
ALTER TABLE IF EXISTS ONLY public.colony_health_statuses DROP CONSTRAINT IF EXISTS colony_health_statuses_pkey;
ALTER TABLE IF EXISTS public.varroa_treatments ALTER COLUMN treatment_id DROP DEFAULT;
ALTER TABLE IF EXISTS public.roles ALTER COLUMN role_id DROP DEFAULT;
ALTER TABLE IF EXISTS public.queen_statuses ALTER COLUMN status_id DROP DEFAULT;
ALTER TABLE IF EXISTS public.queen_cell_statuses ALTER COLUMN status_id DROP DEFAULT;
ALTER TABLE IF EXISTS public.colony_health_statuses ALTER COLUMN status_id DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.varroa_treatments_treatment_id_seq;
DROP TABLE IF EXISTS public.varroa_treatments;
DROP TABLE IF EXISTS public.users;
DROP TABLE IF EXISTS public.user_roles;
DROP SEQUENCE IF EXISTS public.roles_role_id_seq;
DROP TABLE IF EXISTS public.roles;
DROP SEQUENCE IF EXISTS public.queen_statuses_status_id_seq;
DROP TABLE IF EXISTS public.queen_statuses;
DROP SEQUENCE IF EXISTS public.queen_cell_statuses_status_id_seq;
DROP TABLE IF EXISTS public.queen_cell_statuses;
DROP TABLE IF EXISTS public.major_inspections;
DROP TABLE IF EXISTS public.locations;
DROP TABLE IF EXISTS public.hives;
DROP TABLE IF EXISTS public.hive_inspections;
DROP SEQUENCE IF EXISTS public.colony_health_statuses_status_id_seq;
DROP TABLE IF EXISTS public.colony_health_statuses;
DROP FUNCTION IF EXISTS public.update_updated_at_column();
DROP EXTENSION IF EXISTS pgcrypto;
--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- Name: update_updated_at_column(); Type: FUNCTION; Schema: public; Owner: postgres
--

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$



BEGIN



    NEW.updated_at = CURRENT_TIMESTAMP;



    RETURN NEW;



END;



$$;


ALTER FUNCTION public.update_updated_at_column() OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: colony_health_statuses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.colony_health_statuses (
    status_id integer NOT NULL,
    status_name character varying(50),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.colony_health_statuses OWNER TO postgres;

--
-- Name: colony_health_statuses_status_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.colony_health_statuses_status_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.colony_health_statuses_status_id_seq OWNER TO postgres;

--
-- Name: colony_health_statuses_status_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.colony_health_statuses_status_id_seq OWNED BY public.colony_health_statuses.status_id;


--
-- Name: hive_inspections; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.hive_inspections (
    hive_inspection_id uuid DEFAULT gen_random_uuid() NOT NULL,
    major_inspection_id uuid,
    hive_id uuid,
    inspection_time character varying(255),
    colony_health_status_id integer,
    num_chambers integer,
    brood_frames_count integer,
    brood_percentage integer,
    queen_status_id integer,
    approx_honey_weight_kg numeric(8,2),
    drone_comb_frames_count integer,
    drone_comb_percentage numeric(3,0),
    sugar_feed_added boolean DEFAULT false,
    sugar_feed_quantity_kg numeric(8,2),
    brood_chambers_count integer,
    supers_count integer,
    queen_excluder_present boolean DEFAULT false,
    num_varroa_mites_found integer,
    varroa_treatment_id integer,
    varroa_treatment_dosage character varying(255),
    raising_new_queen boolean DEFAULT false,
    queen_cell_age_days integer,
    queen_cell_status_id integer,
    other_notes character varying(255),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.hive_inspections OWNER TO postgres;

--
-- Name: hives; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.hives (
    hive_id uuid DEFAULT gen_random_uuid() NOT NULL,
    location_id uuid,
    hive_name character varying(255),
    description character varying(255),
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.hives OWNER TO postgres;

--
-- Name: locations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.locations (
    location_id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    name character varying(255),
    address character varying(500),
    latitude numeric(9,6),
    longitude numeric(9,6),
    country character varying(100),
    notes character varying(255),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.locations OWNER TO postgres;

--
-- Name: major_inspections; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.major_inspections (
    major_inspection_id uuid DEFAULT gen_random_uuid() NOT NULL,
    location_id uuid,
    inspection_date character varying(255),
    general_notes character varying(255),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.major_inspections OWNER TO postgres;

--
-- Name: queen_cell_statuses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.queen_cell_statuses (
    status_id integer NOT NULL,
    status_name character varying(50),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.queen_cell_statuses OWNER TO postgres;

--
-- Name: queen_cell_statuses_status_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.queen_cell_statuses_status_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.queen_cell_statuses_status_id_seq OWNER TO postgres;

--
-- Name: queen_cell_statuses_status_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.queen_cell_statuses_status_id_seq OWNED BY public.queen_cell_statuses.status_id;


--
-- Name: queen_statuses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.queen_statuses (
    status_id integer NOT NULL,
    status_name character varying(50),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.queen_statuses OWNER TO postgres;

--
-- Name: queen_statuses_status_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.queen_statuses_status_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.queen_statuses_status_id_seq OWNER TO postgres;

--
-- Name: queen_statuses_status_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.queen_statuses_status_id_seq OWNED BY public.queen_statuses.status_id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    role_id integer NOT NULL,
    role_name character varying(50) NOT NULL,
    description character varying(255),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- Name: roles_role_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.roles_role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.roles_role_id_seq OWNER TO postgres;

--
-- Name: roles_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.roles_role_id_seq OWNED BY public.roles.role_id;


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_roles (
    user_id uuid NOT NULL,
    role_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.user_roles OWNER TO postgres;

--
-- Name: users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.users (
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    username character varying(255),
    password_hash character varying(255),
    email character varying(255),
    google_id character varying(255),
    linkedin_id character varying(255),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.users OWNER TO postgres;

--
-- Name: varroa_treatments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.varroa_treatments (
    treatment_id integer NOT NULL,
    treatment_name character varying(100),
    is_active boolean DEFAULT true NOT NULL
);


ALTER TABLE public.varroa_treatments OWNER TO postgres;

--
-- Name: varroa_treatments_treatment_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.varroa_treatments_treatment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER TABLE public.varroa_treatments_treatment_id_seq OWNER TO postgres;

--
-- Name: varroa_treatments_treatment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: postgres
--

ALTER SEQUENCE public.varroa_treatments_treatment_id_seq OWNED BY public.varroa_treatments.treatment_id;


--
-- Name: colony_health_statuses status_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.colony_health_statuses ALTER COLUMN status_id SET DEFAULT nextval('public.colony_health_statuses_status_id_seq'::regclass);


--
-- Name: queen_cell_statuses status_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.queen_cell_statuses ALTER COLUMN status_id SET DEFAULT nextval('public.queen_cell_statuses_status_id_seq'::regclass);


--
-- Name: queen_statuses status_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.queen_statuses ALTER COLUMN status_id SET DEFAULT nextval('public.queen_statuses_status_id_seq'::regclass);


--
-- Name: roles role_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles ALTER COLUMN role_id SET DEFAULT nextval('public.roles_role_id_seq'::regclass);


--
-- Name: varroa_treatments treatment_id; Type: DEFAULT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.varroa_treatments ALTER COLUMN treatment_id SET DEFAULT nextval('public.varroa_treatments_treatment_id_seq'::regclass);


--
-- Name: colony_health_statuses colony_health_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.colony_health_statuses
    ADD CONSTRAINT colony_health_statuses_pkey PRIMARY KEY (status_id);


--
-- Name: hive_inspections hive_inspections_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_pkey PRIMARY KEY (hive_inspection_id);


--
-- Name: hives hives_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hives
    ADD CONSTRAINT hives_pkey PRIMARY KEY (hive_id);


--
-- Name: locations locations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_pkey PRIMARY KEY (location_id);


--
-- Name: major_inspections major_inspections_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.major_inspections
    ADD CONSTRAINT major_inspections_pkey PRIMARY KEY (major_inspection_id);


--
-- Name: queen_cell_statuses queen_cell_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.queen_cell_statuses
    ADD CONSTRAINT queen_cell_statuses_pkey PRIMARY KEY (status_id);


--
-- Name: queen_statuses queen_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.queen_statuses
    ADD CONSTRAINT queen_statuses_pkey PRIMARY KEY (status_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (role_id);


--
-- Name: roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: varroa_treatments varroa_treatments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.varroa_treatments
    ADD CONSTRAINT varroa_treatments_pkey PRIMARY KEY (treatment_id);


--
-- Name: hive_inspections hive_inspections_colony_health_status_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_colony_health_status_id_fkey FOREIGN KEY (colony_health_status_id) REFERENCES public.colony_health_statuses(status_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: hive_inspections hive_inspections_hive_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_hive_id_fkey FOREIGN KEY (hive_id) REFERENCES public.hives(hive_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: hive_inspections hive_inspections_major_inspection_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_major_inspection_id_fkey FOREIGN KEY (major_inspection_id) REFERENCES public.major_inspections(major_inspection_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: hive_inspections hive_inspections_queen_cell_status_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_queen_cell_status_id_fkey FOREIGN KEY (queen_cell_status_id) REFERENCES public.queen_cell_statuses(status_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: hive_inspections hive_inspections_queen_status_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_queen_status_id_fkey FOREIGN KEY (queen_status_id) REFERENCES public.queen_statuses(status_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: hive_inspections hive_inspections_varroa_treatment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hive_inspections
    ADD CONSTRAINT hive_inspections_varroa_treatment_id_fkey FOREIGN KEY (varroa_treatment_id) REFERENCES public.varroa_treatments(treatment_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: hives hives_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.hives
    ADD CONSTRAINT hives_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(location_id) ON UPDATE CASCADE;


--
-- Name: locations locations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: major_inspections major_inspections_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.major_inspections
    ADD CONSTRAINT major_inspections_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(location_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict MSkbgiqFpHhDvh9lSiauHvchPtNF1pFfLbK81k8c9kYArsKudl7tu4BRm7f4Kol

