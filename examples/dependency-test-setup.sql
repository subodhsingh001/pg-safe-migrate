CREATE TABLE public.dependency_accounts (
    id bigint PRIMARY KEY
);

CREATE TABLE public.dependency_test (
    id bigint PRIMARY KEY,
    account_id bigint REFERENCES public.dependency_accounts(id),
    email text
);

CREATE TABLE public.dependency_orders (
    id bigint PRIMARY KEY,
    customer_id bigint REFERENCES public.dependency_test(id)
);

CREATE INDEX dependency_email_idx
ON public.dependency_test(email);

CREATE VIEW public.dependency_email_view AS
SELECT id, email
FROM public.dependency_test;

CREATE FUNCTION public.dependency_email_check()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN NEW;
END;
$$;

CREATE TRIGGER dependency_email_trigger
BEFORE UPDATE OF email
ON public.dependency_test
FOR EACH ROW
EXECUTE FUNCTION public.dependency_email_check();