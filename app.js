const express = require('express');
const app = express();
const mongoose = require('mongoose');
const Listing = require('./models/listing');
const path = require('path');
const methodOverride = require('method-override');
const ejsMate = require('ejs-mate');
const User = require('./models/user.js');
const session = require('express-session');
const passport = require('passport');
const LocalStrategy = require('passport-local');

app.use(methodOverride("_method"));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.engine('ejs', ejsMate);
app.use(express.static(path.join(__dirname, "/public")));

const sessionOptions = {
    secret: "mysupersecret",
    resave: false,
    saveUninitialized: true,
    cookie: {
        expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
    }
};

app.use(session(sessionOptions));

app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// Middleware to make currentUser available to all templates
app.use((req, res, next) => {
    res.locals.currentUser = req.user;
    next();
});

async function main() {
    await mongoose.connect("mongodb://127.0.0.1:27017/wanderlust");
}
main().then(() => {
    console.log("Connected To Database");
}).catch((err) => {
    console.log(err);
});

// Middleware to check if user is logged in
const isLoggedIn = (req, res, next) => {
    if (!req.isAuthenticated()) {
        req.session.redirectUrl = req.originalUrl;
        return res.redirect("/login");
    }
    next();
};

// Middleware to check if the current user is the owner
const isOwner = async (req, res, next) => {
    let { id } = req.params;
    let listing = await Listing.findById(id);
    if (!listing.owner.equals(res.locals.currentUser._id)) {
        return res.redirect(`/listings/${id}`);
    }
    next();
};

app.get('/', (req, res) => {
    res.send("Hi , i am Root !");
});

//Index Route
app.get('/listings', async (req, res) => {
    const allListings = await Listing.find({});
    res.render('listings/index', { allListings });
});

//New Route --> make sure to place this code before Show Route****
app.get('/listings/new', isLoggedIn, (req, res) => {
    res.render('listings/new.ejs');
});

//Show Route (Read)
app.get('/listings/:id', async (req, res) => {
    let { id } = req.params;
    const listing = await Listing.findById(id).populate("owner");
    res.render('listings/show.ejs', { listing });
});

//Create new listing
app.post('/listings', isLoggedIn, async (req, res) => {
    const newListing = new Listing(req.body.listing);
    newListing.owner = req.user._id;
    await newListing.save();
    res.redirect('/listings');
});

//Edit Form
app.get('/listings/edit/:id', isLoggedIn, isOwner, async (req, res) => {
    let { id } = req.params;
    let currListing = await Listing.findById(id);
    res.render('listings/edit.ejs', { currListing });
});

//Update Listing
app.put('/listings/:id', isLoggedIn, isOwner, async (req, res) => {
    let { id } = req.params;
    await Listing.findByIdAndUpdate(id, { ...req.body.listing });
    res.redirect('/listings');
});

//Delete Route
app.delete('/listings/:id', isLoggedIn, isOwner, async (req, res) => {
    let { id } = req.params;
    await Listing.findByIdAndDelete(id);
    res.redirect('/listings');
});

// Registration Routes
app.get("/signup", (req, res) => {
    res.render("users/signup.ejs");
});

app.post("/signup", async (req, res, next) => {
    try {
        let { username, email, password } = req.body;
        const newUser = new User({ email, username });
        const registeredUser = await User.register(newUser, password);
        req.login(registeredUser, (err) => {
            if (err) {
                return next(err);
            }
            res.redirect("/listings");
        });
    } catch (e) {
        res.redirect("/signup");
    }
});

// Login Routes
app.get("/login", (req, res) => {
    res.render("users/login.ejs");
});

app.post(
    "/login",
    passport.authenticate("local", {
        failureRedirect: "/login?error=true"
    }),
    (req, res) => {
        res.redirect(req.session.redirectUrl || '/listings');
    }
);
// Logout Route
app.get("/logout", (req, res, next) => {
    req.logout((err) => {
        if (err) {
            return next(err);
        }
        res.redirect("/listings");
    });
});

app.listen(3000, () => {
    console.log("App is listening on port 3000");
});