import { Link, useLocation } from "react-router-dom";
import { content } from "../../content";
import { ROUTE_PATHS } from "../../routing/routes";

const footerLinks = [
	{ label: content["footer.about"], to: ROUTE_PATHS.about },
	{ label: content["footer.imprint"], to: content["footer.imprint.link"] },
	{
		label: content["footer.privacyPolicy"],
		to: content["footer.privacyPolicy.link"],
	},
] as const;

interface FooterProps {
	/** Breite Seiten (Landingpage) zeigen die Links ab `md` nebeneinander. */
	wide?: boolean;
}

export function Footer({ wide = false }: FooterProps) {
	const { pathname } = useLocation();

	return (
		<footer className="bg-white">
			<nav
				aria-label={content["footer.ariaLabel"]}
				className={`flex flex-col gap-4 pt-6 px-8 pb-8 rounded-t-4xl bg-sky-100 ${
					wide ? "md:flex-row md:gap-8" : ""
				}`}
			>
				{footerLinks.map((link) => (
					<Link
						key={link.to}
						to={link.to}
						aria-current={pathname === link.to ? "page" : undefined}
						className={`text-lg text-sky-900 active:text-sky-800 hover:text-sky-800 ${
							pathname === link.to ? "font-bold" : "font-medium"
						}`}
					>
						{link.label}
					</Link>
				))}
			</nav>
		</footer>
	);
}
